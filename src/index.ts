import { createContextKey, createContextValues, type ContextValues } from "@connectrpc/connect";
import type { Context, Env, MiddlewareHandler } from "hono";
import {
  createConnectDispatcher,
  normalizePathPrefix,
  type ConnectFetchOptions,
  type ConnectRouterSource,
} from "./fetch.js";

export {
  createConnectFetchHandler,
  type ConnectFetchHandler,
  type ConnectFetchOptions,
  type ConnectRouterSource,
} from "./fetch.js";

/**
 * Connect context key holding the active Hono `Context` for requests dispatched
 * through `connectMiddleware`.
 */
export const honoContextKey = createContextKey<Context | undefined>(undefined);

export interface ConnectHonoOptions<E extends Env = Env> extends Omit<
  ConnectFetchOptions,
  "requestPathPrefix" | "contextValues"
> {
  /**
   * Optional mount path prefix to strip before matching Connect handler paths.
   * Pass a static string (for example `"/rpc"`) or a function that derives the
   * prefix from the Hono context (for example
   * `(c) => \`/instances/${c.req.param("id")}\``).
   */
  requestPathPrefix?: string | ((c: Context<E>) => string);
  /**
   * Produce Connect `ContextValues` for each matched Hono request.
   * `honoContextKey` is populated automatically unless set explicitly.
   */
  contextValues?: (c: Context<E>) => ContextValues | Promise<ContextValues>;
}

/**
 * Create a Hono middleware that dispatches matching Connect RPC requests and
 * falls through to `next()` for non-matching paths.
 */
export function connectMiddleware<E extends Env = Env>(
  router: ConnectRouterSource,
  options: ConnectHonoOptions<E> = {},
): MiddlewareHandler<E> {
  const { requestPathPrefix, bufferRequestBody = false, contextValues } = options;
  const staticPrefix =
    typeof requestPathPrefix === "string" ? normalizePathPrefix(requestPathPrefix) : undefined;
  const dispatcher = createConnectDispatcher(router, bufferRequestBody);

  return async (c, next) => {
    const prefix =
      typeof requestPathPrefix === "function"
        ? normalizePathPrefix(requestPathPrefix(c))
        : (staticPrefix ?? "");
    const handler = dispatcher.match(c.req.path, prefix);
    if (!handler) return next();

    const values = contextValues ? await contextValues(c) : createContextValues();
    if (values.get(honoContextKey) === undefined) {
      values.set(honoContextKey, c as unknown as Context);
    }
    return dispatcher.invoke(handler, c.req.raw, values);
  };
}
