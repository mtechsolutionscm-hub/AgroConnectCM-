/**
 * Reusable helpers and types for TanStack Start server routes and server
 * functions. Standardizes handler signatures and prevents passing a `server`
 * block into options that don't accept it (e.g. `createServerFn` options).
 *
 * These helpers only shape types — no runtime wrapping — so they add zero
 * overhead and stay safe to import from any `.ts`/`.functions.ts`/route file.
 */

import type { createServerFn } from "@tanstack/react-start";

// ─────────────────────────────────────────────────────────────────────────────
// Server routes (src/routes/api/**)
// ─────────────────────────────────────────────────────────────────────────────

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "OPTIONS";

/** Context passed to every server route handler. */
export interface RouteHandlerCtx<TParams = Record<string, string>> {
  request: Request;
  params: TParams;
  context: Record<string, unknown>;
}

/** Standard signature for a single HTTP method handler on a file route. */
export type RouteHandler<TParams = Record<string, string>> = (
  ctx: RouteHandlerCtx<TParams>,
) => Response | Promise<Response>;

/** Map of HTTP methods to handlers, as expected by `createFileRoute({ server: { handlers } })`. */
export type RouteHandlers<TParams = Record<string, string>> = Partial<
  Record<HttpMethod, RouteHandler<TParams>>
>;

/**
 * Identity helper that types a `server.handlers` object for a file route.
 * Use it to get autocomplete + method typing without repeating shapes.
 *
 * @example
 *   export const Route = createFileRoute("/api/hello")({
 *     server: { handlers: defineRouteHandlers({
 *       GET: async () => Response.json({ ok: true }),
 *     }) },
 *   });
 */
export function defineRouteHandlers<TParams = Record<string, string>>(
  handlers: RouteHandlers<TParams>,
): RouteHandlers<TParams> {
  return handlers;
}

// ─────────────────────────────────────────────────────────────────────────────
// Server functions (createServerFn)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Allowed option keys for `createServerFn`. Notably excludes `server` — that
 * belongs on `createFileRoute`, not on server functions. Referencing this type
 * in wrappers prevents copy/paste mistakes where a `server: { handlers }`
 * block is passed to `createServerFn(...)`.
 */
export type ServerFnOptions = NonNullable<Parameters<typeof createServerFn>[0]>;

/** Handler payload passed to `.handler(async ({ data, context }) => ...)`. */
export interface ServerFnHandlerArgs<TData = unknown, TContext = unknown> {
  data: TData;
  context: TContext;
}

export type ServerFnHandler<TData, TContext, TResult> = (
  args: ServerFnHandlerArgs<TData, TContext>,
) => Promise<TResult> | TResult;

/**
 * Compile-time guard: throws a type error if `opts` accidentally contains a
 * `server` key (which would silently be ignored by `createServerFn`).
 *
 * @example
 *   export const getThing = createServerFn(assertNoServerKey({ method: "GET" }))
 *     .handler(async () => ({ ok: true }));
 */
export function assertNoServerKey<T extends ServerFnOptions>(
  opts: T & { server?: never },
): T {
  return opts;
}
