import { describe, expect, it } from "vitest";
import { createConnectRouter, createContextKey, createContextValues } from "@connectrpc/connect";
import { Hono } from "hono";
import { connectMiddleware, honoContextKey } from "./index.js";
import { EchoService } from "./test-service.js";

const tenantKey = createContextKey<string>("none");

describe("connectMiddleware", () => {
  it("dispatches RPCs, falls through to next(), and lets outer Hono middleware mutate headers", async () => {
    type AppEnv = { Bindings: { REGION: string }; Variables: { tenant: string } };
    const app = new Hono<AppEnv>();

    const router = createConnectRouter().service(EchoService, {
      say(req, ctx) {
        const honoCtx = ctx.values.get(honoContextKey);
        const region = (honoCtx?.env as AppEnv["Bindings"] | undefined)?.REGION ?? "local";
        return {
          sentence: `${ctx.values.get(tenantKey)}@${region}:${(req as { sentence: string }).sentence}`,
        };
      },
    });

    app.use("/*", async (c, next) => {
      c.set("tenant", c.req.header("x-tenant") ?? "anon");
      await next();
      c.res.headers.set("x-served-by", "hono-outer");
    });

    app.use(
      "/*",
      connectMiddleware<AppEnv>(router, {
        contextValues: (c) => createContextValues().set(tenantKey, c.get("tenant")),
      }),
    );

    app.get("/health", (c) => c.text("ok"));

    const rpcRes = await app.fetch(
      new Request("https://example.test/example.v1.EchoService/Say", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-tenant": "acme" },
        body: JSON.stringify({ sentence: "hi" }),
      }),
      { REGION: "syd" },
    );
    expect(rpcRes.status).toBe(200);
    expect(rpcRes.headers.get("x-served-by")).toBe("hono-outer");
    await expect(rpcRes.json()).resolves.toEqual({ sentence: "acme@syd:hi" });

    const healthRes = await app.fetch(new Request("https://example.test/health"), {
      REGION: "syd",
    });
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers.get("x-served-by")).toBe("hono-outer");
    await expect(healthRes.text()).resolves.toBe("ok");
  });

  it("supports dynamic requestPathPrefix inside nested Hono sub-routers", async () => {
    const router = createConnectRouter().service(EchoService, {
      say(req, ctx) {
        const honoCtx = ctx.values.get(honoContextKey);
        return {
          sentence: `${honoCtx?.req.param("org")}/${honoCtx?.req.param("slug")}:${(req as { sentence: string }).sentence}`,
        };
      },
    });

    const instanceApp = new Hono();
    instanceApp.use(
      "/*",
      connectMiddleware(router, {
        requestPathPrefix: (c) => `/instances/${c.req.param("org")}/${c.req.param("slug")}`,
      }),
    );

    const app = new Hono();
    app.route("/instances/:org/:slug", instanceApp);

    const res = await app.fetch(
      new Request("https://example.test/instances/protorip/main/example.v1.EchoService/Say", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sentence: "nested" }),
      }),
    );
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ sentence: "protorip/main:nested" });
  });
});
