# @protorip/connect-hono

Hono and Web Fetch adapter for [ConnectRPC](https://connectrpc.com/).

`@protorip/connect-hono` mounts a `@connectrpc/connect` `ConnectRouter` onto a [Hono](https://hono.dev/) application or any Web Fetch runtime (Cloudflare Workers, Deno, Bun, or Node.js) with typed `ContextValues` bridging, path prefix stripping, lazy router initialization, and optional request-body buffering.

## Requirements

- `@connectrpc/connect` `^2.0.0`
- `hono` `^4.0.0` (optional if you only import `@protorip/connect-hono/fetch`)
- Node.js `>=20`, Cloudflare Workers, Bun, or Deno

## Installation

```sh
npm install @protorip/connect-hono @connectrpc/connect hono
```

If you only need the framework-agnostic Fetch handler (`@protorip/connect-hono/fetch`), you do not need to install `hono`.

## Usage

### Hono middleware

Assemble a `ConnectRouter` with `createConnectRouter` and pass it to `connectMiddleware`. Non-matching requests fall through to `next()`.

```ts
import {
  createConnectRouter,
  createContextKey,
  createContextValues,
  type ServiceImpl,
} from "@connectrpc/connect";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { connectMiddleware, honoContextKey } from "@protorip/connect-hono";
import { ElizaService } from "./gen/eliza_pb.js";

type AppEnv = {
  Bindings: { ENVIRONMENT: string };
  Variables: { userId: string };
};

const userIdKey = createContextKey<string | undefined>(undefined);

const elizaService: ServiceImpl<typeof ElizaService> = {
  say(req, ctx) {
    const userId = ctx.values.get(userIdKey);
    const c = ctx.values.get(honoContextKey);
    return { sentence: `[${userId ?? "anon"}:${c?.env.ENVIRONMENT}] ${req.sentence}` };
  },
};

const connectRouter = createConnectRouter().service(ElizaService, elizaService);

const app = new Hono<AppEnv>();

app.use("/*", cors());
app.use(
  "/*",
  connectMiddleware<AppEnv>(connectRouter, {
    bufferRequestBody: true,
    contextValues: (c) => createContextValues().set(userIdKey, c.get("userId")),
  }),
);

app.get("/health", (c) => c.text("ok"));

export default app;
```

### Lazy router initialization

Pass a zero-argument factory `() => ConnectRouter` to defer router construction until the first incoming request. The router and handler map are created once and cached for subsequent requests.

```ts
app.use(
  "/*",
  connectMiddleware(() => createConnectRouter().service(ElizaService, elizaService)),
);
```

### Nested Hono sub-routers and mount prefixes

When mounting Connect routes under a static or parameterized path, pass `requestPathPrefix` so the adapter strips the mount prefix before matching Connect service paths.

```ts
import { createConnectRouter } from "@connectrpc/connect";
import { Hono } from "hono";
import { connectMiddleware } from "@protorip/connect-hono";
import { ElizaService } from "./gen/eliza_pb.js";

const connectRouter = createConnectRouter().service(ElizaService, elizaService);

const tenantApp = new Hono();
tenantApp.use(
  "/*",
  connectMiddleware(connectRouter, {
    requestPathPrefix: (c) => `/tenants/${c.req.param("tenantId")}`,
  }),
);

const app = new Hono();
app.route("/tenants/:tenantId", tenantApp);
```

### Framework-agnostic Fetch handler

Import `createConnectFetchHandler` from `@protorip/connect-hono/fetch` when running directly on Cloudflare Workers, `Deno.serve`, `Bun.serve`, or `@hono/node-server` without Hono.

```ts
import { createConnectRouter } from "@connectrpc/connect";
import { createConnectFetchHandler } from "@protorip/connect-hono/fetch";
import { ElizaService } from "./gen/eliza_pb.js";

const connectRouter = createConnectRouter().service(ElizaService, elizaService);

const handleConnect = createConnectFetchHandler(connectRouter, {
  requestPathPrefix: "/rpc",
  bufferRequestBody: true,
});

export default {
  async fetch(request: Request): Promise<Response> {
    const rpcResponse = await handleConnect(request);
    if (rpcResponse) return rpcResponse;
    return new Response("Not found", { status: 404 });
  },
};
```

## Options

Configure Connect router behavior (such as `interceptors`, `readMaxBytes`, `writeMaxBytes`, `grpc`, `grpcWeb`, and `acceptCompression`) directly on `createConnectRouter(...)`.

Both `connectMiddleware(router, options?)` and `createConnectFetchHandler(router, options?)` accept:

| Option              | Type                                                                                                                   | Default     | Description                                                                                                                                                                                                              |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `requestPathPrefix` | `string \| ((c: Context<E>) => string)` (`string` only for `@protorip/connect-hono/fetch`)                                       | `""`        | Path prefix stripped before matching Connect handler paths. Trailing slashes are normalized.                                                                                                                             |
| `bufferRequestBody` | `boolean`                                                                                                                        | `false`     | Buffers non-`GET`/`HEAD` request bodies with `request.arrayBuffer()` before passing the request to Connect. Recommended on Cloudflare Workers and Wrangler to avoid body-drain errors on rejected or unimplemented RPCs. |
| `contextValues`     | `(c: Context<E>) => ContextValues \| Promise<ContextValues>` (or `(request: Request) => ...` for `@protorip/connect-hono/fetch`) | `undefined` | Builds Connect `ContextValues` per matched request. In Hono middleware, `honoContextKey` is attached automatically unless set explicitly.                                                                                |

## License

Apache-2.0. Maintained by [protos.rip](https://protos.rip).
