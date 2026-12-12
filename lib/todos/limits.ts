// Field limits shared by the API schemas and the UI (kept zod-free so client
// components can import them without bundling zod).
export const TITLE_MAX = 200;
export const DESCRIPTION_MAX = 1000;
export const QUERY_MAX = 200;
