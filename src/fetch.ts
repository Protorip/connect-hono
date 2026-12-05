import type { ConnectRouter, ContextValues } from "@connectrpc/connect";
import {
  universalServerRequestFromFetch,
  universalServerResponseToFetch,
  type UniversalHandler,
} from "@connectrpc/connect/protocol";

/**
 * A prebuilt `ConnectRouter` or a zero-argument factory invoked lazily once on
 * the first request and cached for subsequent requests.
 */
export type ConnectRouterSource = ConnectRouter | (() => ConnectRouter);

export interface ConnectFetchOptions {
  /**
   * Optional mount path prefix to strip before matching Connect handler paths
   * (for example `"/rpc"` or `"/api/v1"`). Trailing slashes are normalized.
   */
  requestPathPrefix?: string;
  /**
   * Buffer non-GET/HEAD request bodies with `request.arrayBuffer()` before
   * passing them to Connect. Defaults to `false`.
   *
   * Enable on runtimes such as Cloudflare Workers / Wrangler where an
   * unconsumed `ReadableStream` reader (for example on an unimplemented RPC)
   * can trigger body-drain errors.
   */
  bufferRequestBody?: boolean;
  /** Produce Connect `ContextValues` for each matched request. */
  contextValues?: (request: Request) => ContextValues | Promise<ContextValues>;
}

export type ConnectFetchHandler = (
  request: Request,
  contextValues?: ContextValues,
) => Promise<Response | null>;

/** @internal */
export function normalizePathPrefix(prefix: string | undefined): string {
  if (!prefix) return "";
  const trimmed = prefix.replace(/\/+$/, "");
  if (!trimmed) return "";
  return trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
}

/** @internal */
export function stripPathPrefix(pathname: string, prefix: string): string | null {
  if (!prefix) return pathname;
  if (!pathname.startsWith(`${prefix}/`)) return null;
  return pathname.slice(prefix.length);
}

/** @internal */
export interface ConnectDispatcher {
  match(pathname: string, prefix?: string): UniversalHandler | undefined;
  invoke(
    handler: UniversalHandler,
    request: Request,
    contextValues?: ContextValues,
  ): Promise<Response>;
}

function buildHandlerMap(router: ConnectRouter): Map<string, UniversalHandler> {
  return new Map(router.handlers.map((handler) => [handler.requestPath, handler] as const));
}

/** @internal */
export function createConnectDispatcher(
  routerSource: ConnectRouterSource,
  bufferRequestBody = false,
): ConnectDispatcher {
  let handlers = typeof routerSource === "function" ? undefined : buildHandlerMap(routerSource);

  const getHandlers = (): Map<string, UniversalHandler> => {
    if (!handlers) {
      handlers = buildHandlerMap((routerSource as () => ConnectRouter)());
    }
    return handlers;
  };

  return {
    match(pathname: string, prefix = ""): UniversalHandler | undefined {
      const stripped = stripPathPrefix(pathname, prefix);
      if (stripped === null) return undefined;
      return getHandlers().get(stripped);
    },
    async invoke(
      handler: UniversalHandler,
      request: Request,
      contextValues?: ContextValues,
    ): Promise<Response> {
      let effectiveRequest = request;
      if (bufferRequestBody && request.method !== "GET" && request.method !== "HEAD") {
        const body = await request.arrayBuffer();
        effectiveRequest = new Request(request.url, {
          method: request.method,
          headers: request.headers,
          body,
          signal: request.signal,
        });
      }
      const universalRequest = universalServerRequestFromFetch(effectiveRequest, {});
      if (contextValues) {
        universalRequest.contextValues = contextValues;
      }
      const universalResponse = await handler(universalRequest);
      return universalServerResponseToFetch(universalResponse);
    },
  };
}

/**
 * Create a Web Fetch handler that dispatches matching Connect RPC requests and
 * returns `null` when the request path does not match any registered service.
 */
export function createConnectFetchHandler(
  router: ConnectRouterSource,
  options: ConnectFetchOptions = {},
): ConnectFetchHandler {
  const { requestPathPrefix, bufferRequestBody = false, contextValues } = options;
  const prefix = normalizePathPrefix(requestPathPrefix);
  const dispatcher = createConnectDispatcher(router, bufferRequestBody);

  return async (request: Request, contextValuesOverride?: ContextValues) => {
    const pathname = new URL(request.url).pathname;
    const handler = dispatcher.match(pathname, prefix);
    if (!handler) return null;
    const values =
      contextValuesOverride ?? (contextValues ? await contextValues(request) : undefined);
    return dispatcher.invoke(handler, request, values);
  };
}
