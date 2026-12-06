# Contributing to @protorip/connect-hono

`@protorip/connect-hono` is an Apache-2.0 Hono and Web Fetch adapter for ConnectRPC.

## Development setup

Prerequisites:

- Node.js 20 or later (CI uses Node.js 24)
- `pnpm`

From the repository root:

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm typecheck
pnpm build
pnpm test
```

## Pull request checklist

- Place direct tests beside the source under `src/` and run them with `pnpm test`.
- Run `pnpm typecheck`, `pnpm build`, and `pnpm test` before opening a pull request.
- Keep zero runtime dependencies outside the `@connectrpc/connect` and optional `hono` peer dependencies.
- Contributions submitted to this repository are licensed under Apache-2.0, as described in [LICENSE](./LICENSE).

## Security

Do not open public issues for security vulnerabilities. Report vulnerabilities privately through [GitHub Security Advisories](https://github.com/Protorip/connect-hono/security/advisories/new).
