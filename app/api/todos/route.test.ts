import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_TODOS } from "@/lib/todos/service";
import { resetStore } from "@/lib/todos/store";
import * as item from "./[id]/route";
import * as collection from "./route";

// connection() needs a live Next request scope; outside Next it is a no-op.
vi.mock("next/server", () => ({ connection: async () => {} }));

const BASE = "http://localhost/api/todos";

function jsonRequest(method: string, url: string, body?: unknown) {
  return new Request(url, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function ctx(id: string) {
  return { params: Promise.resolve({ id }) };
}

async function create(title: string) {
  const res = await collection.POST(jsonRequest("POST", BASE, { title }));
  return (await res.json()) as { id: string; title: string };
}

beforeEach(() => {
  resetStore();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("/api/todos", () => {
  it("POST puts the base path in the Location header", async () => {
    vi.stubEnv("NEXT_PUBLIC_BASE_PATH", "/todo");
    const res = await collection.POST(jsonRequest("POST", BASE, { title: "a" }));
    const { id } = await res.json();
    expect(res.headers.get("location")).toBe(`/todo/api/todos/${id}`);
  });

  it("POST creates a todo and returns 201", async () => {
    const res = await collection.POST(
      jsonRequest("POST", BASE, { title: "  hello " }),
    );
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.title).toBe("hello");
    expect(res.headers.get("location")).toBe(`/api/todos/${body.id}`);
  });

  it("POST rejects malformed JSON with 400", async () => {
    const res = await collection.POST(
      new Request(BASE, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{not json",
      }),
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("invalid_json");
  });

  it("POST rejects an invalid body with 400 and field details", async () => {
    const res = await collection.POST(
      jsonRequest("POST", BASE, { title: "", extra: 1 }),
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("validation_error");
    expect(Array.isArray(body.error.details)).toBe(true);
  });

  it("POST rejects an oversized body with 413", async () => {
    const res = await collection.POST(
      jsonRequest("POST", BASE, { title: "a", pad: "x".repeat(20_000) }),
    );
    expect(res.status).toBe(413);
    expect((await res.json()).error.code).toBe("payload_too_large");
  });

  it("POST returns 409 when the list is full", async () => {
    for (let i = 0; i < MAX_TODOS; i++) await create(`t${i}`);
    const res = await collection.POST(jsonRequest("POST", BASE, { title: "x" }));
    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe("limit_reached");
  });

  it("GET lists with filter, search and meta counts", async () => {
    const a = await create("Buy milk");
    await create("Walk dog");
    await item.PATCH(
      jsonRequest("PATCH", `${BASE}/${a.id}`, { completed: true }),
      ctx(a.id),
    );

    const res = await collection.GET(
      new Request(`${BASE}?status=completed&q=milk`),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toHaveLength(1);
    expect(body.data[0].id).toBe(a.id);
    expect(body.meta).toEqual({ total: 2, active: 1, completed: 1 });
  });

  it("GET rejects an invalid query with 400", async () => {
    const res = await collection.GET(new Request(`${BASE}?sort=nope`));
    expect(res.status).toBe(400);
  });

  it("DELETE ?status=completed clears completed todos", async () => {
    const a = await create("a");
    await create("b");
    await item.PATCH(
      jsonRequest("PATCH", `${BASE}/${a.id}`, { completed: true }),
      ctx(a.id),
    );
    const res = await collection.DELETE(
      new Request(`${BASE}?status=completed`, { method: "DELETE" }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ deleted: 1 });
  });

  it("DELETE without ?status=completed is rejected", async () => {
    const res = await collection.DELETE(
      new Request(BASE, { method: "DELETE" }),
    );
    expect(res.status).toBe(400);
  });
});

describe("/api/todos/:id", () => {
  it("GET returns the todo or 404", async () => {
    const a = await create("a");
    const ok = await item.GET(new Request(`${BASE}/${a.id}`), ctx(a.id));
    expect(ok.status).toBe(200);
    expect((await ok.json()).id).toBe(a.id);

    const missing = await item.GET(new Request(`${BASE}/nope`), ctx("nope"));
    expect(missing.status).toBe(404);
    expect((await missing.json()).error.code).toBe("not_found");
  });

  it("PATCH updates fields", async () => {
    const a = await create("a");
    const res = await item.PATCH(
      jsonRequest("PATCH", `${BASE}/${a.id}`, {
        title: "b",
        completed: true,
      }),
      ctx(a.id),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ title: "b", completed: true });
  });

  it("PATCH rejects an empty patch and unknown ids", async () => {
    const a = await create("a");
    const empty = await item.PATCH(
      jsonRequest("PATCH", `${BASE}/${a.id}`, {}),
      ctx(a.id),
    );
    expect(empty.status).toBe(400);

    const missing = await item.PATCH(
      jsonRequest("PATCH", `${BASE}/nope`, { completed: true }),
      ctx("nope"),
    );
    expect(missing.status).toBe(404);
  });

  it("DELETE returns 204, then 404", async () => {
    const a = await create("a");
    const res = await item.DELETE(
      new Request(`${BASE}/${a.id}`, { method: "DELETE" }),
      ctx(a.id),
    );
    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");

    const again = await item.DELETE(
      new Request(`${BASE}/${a.id}`, { method: "DELETE" }),
      ctx(a.id),
    );
    expect(again.status).toBe(404);
  });
});
