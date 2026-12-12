#!/bin/sh
# End-to-end check that one Docker image serves under any base path.
#
# Builds the image once, then starts it with several BASE_PATH values and
# checks pages, assets, the API, the health check and server rendering
# under each. Run it after upgrading Next.js: it fails if the build output
# changed in a way scripts/base-path-runtime.mjs cannot handle.
#
# Usage: pnpm test:e2e        (needs Docker and curl; uses port 5690)
set -u
cd "$(dirname "$0")/.." || exit 1

IMAGE=todo-app:e2e
PORT=${E2E_PORT:-5690}
NAME=todo-e2e-$$
ORIGIN=http://127.0.0.1:$PORT
failures=0

cleanup() {
  docker rm -f "$NAME" "$NAME-invalid" >/dev/null 2>&1 || true
}
trap cleanup EXIT INT TERM

pass() { echo "  ok   $*"; }
fail() {
  echo "  FAIL $*"
  failures=$((failures + 1))
}

expect_status() { # <status> <path>
  got=$(curl -s -o /dev/null -w '%{http_code}' "$ORIGIN$2" || true)
  if [ "$got" = "$1" ]; then pass "$got $2"; else fail "$got (want $1) $2"; fi
}

wait_healthy() {
  tries=0
  while [ "$tries" -lt 60 ]; do
    status=$(docker inspect -f '{{.State.Health.Status}}' "$NAME" 2>/dev/null || echo gone)
    [ "$status" = healthy ] && return 0
    [ "$status" = gone ] && return 1
    tries=$((tries + 1))
    sleep 1
  done
  return 1
}

check_base_path() { # <BASE_PATH value>
  bp=$1
  home=${bp:-/}
  echo "BASE_PATH=\"$bp\""
  docker run -d --name "$NAME" -p "127.0.0.1:$PORT:5656" -e "BASE_PATH=$bp" "$IMAGE" >/dev/null
  if wait_healthy; then
    pass "container healthy"
  else
    fail "container not healthy"
    docker logs "$NAME" 2>&1 | tail -n 20
    cleanup
    return
  fi

  expect_status 200 "$home"
  expect_status 200 "$bp/api/health"
  expect_status 200 "$bp/api/todos"
  expect_status 200 "$bp/api/openapi.json"
  if [ -n "$bp" ]; then
    expect_status 404 "/"
    expect_status 404 "/api/health"
  fi

  location=$(curl -s -o /dev/null -w '%header{location}' -X POST "$ORIGIN$bp/api/todos" \
    -H 'content-type: application/json' -d '{"title":"e2e-server-render-check"}' || true)
  case $location in
    "$bp/api/todos/"*) pass "Location $location" ;;
    *) fail "Location \"$location\"" ;;
  esac

  html=$(curl -s "$ORIGIN$home" || true)
  case $html in
    *e2e-server-render-check*) pass "todo list rendered on the server" ;;
    *) fail "todo list not rendered on the server" ;;
  esac
  case $html in
    *__BASE_PATH__*) fail "base path marker left in the HTML" ;;
    *) pass "no base path marker in the HTML" ;;
  esac
  asset=$(printf '%s' "$html" | grep -o "\"$bp/_next/static/[^\"]*\.js\"" | head -n 1 | tr -d '"')
  if [ -n "$asset" ]; then expect_status 200 "$asset"; else fail "no script under $bp/_next/static"; fi

  servers=$(curl -s "$ORIGIN$bp/api/openapi.json" | grep -o '"servers":\[{"url":"[^"]*"}\]' || true)
  if [ "$servers" = "\"servers\":[{\"url\":\"$bp/api\"}]" ]; then
    pass "OpenAPI server URL $bp/api"
  else
    fail "OpenAPI $servers"
  fi

  if docker logs "$NAME" 2>&1 | grep -q "Failed to parse postponed state"; then
    fail "server could not resume the prerendered page"
  else
    pass "prerendered page resumed"
  fi
  cleanup
}

echo "Building $IMAGE once"
docker build -q -t "$IMAGE" . >/dev/null || exit 1

check_base_path /todo
check_base_path ""
check_base_path /apps/todo

echo "BASE_PATH=\"/bad path\""
output=$(timeout 30 docker run --rm --name "$NAME-invalid" -e "BASE_PATH=/bad path" "$IMAGE" 2>&1)
if [ $? -eq 0 ]; then
  fail "started with an invalid BASE_PATH"
else
  case $output in
    *"Invalid BASE_PATH"*) pass "refused: $(printf '%s' "$output" | head -n 1 | cut -c 1-80)..." ;;
    *) fail "stopped without the validation message: $output" ;;
  esac
fi

if [ "$failures" -eq 0 ]; then
  echo "All base path checks passed."
else
  echo "$failures check(s) failed."
  exit 1
fi
