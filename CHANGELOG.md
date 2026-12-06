# Changelog

All notable changes to `@protorip/connect-hono` are documented in this file.

## 0.1.0

- Added `connectMiddleware` and `honoContextKey` for mounting a `@connectrpc/connect` `ConnectRouter` (or lazy factory) onto Hono applications with typed `ContextValues` bridging, static or dynamic `requestPathPrefix` stripping, and optional `bufferRequestBody` support.
- Added framework-agnostic `createConnectFetchHandler` at `@protorip/connect-hono/fetch` with `hono` as an optional peer dependency.
