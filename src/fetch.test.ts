import { describe, expect, it, vi } from "vitest";
import { createConnectRouter, createContextKey, createContextValues } from "@connectrpc/connect";
import { createConnectFetchHandler } from "./fetch.js";
import { EchoService } from "./test-service.js";

const requestTagKey = createContextKey<string>("default");

function createEchoRouter() {
  return createConnectRouter().service(EchoService, {
    say(req, ctx) {
      const tag = ctx.values.get(requestTagKey);
      return { sentence: `${tag}:${(req as { sentence: string }).sentence}` };
    },
    ping(req) {
      return { sentence: `pong:${(req as { sentence: string }).sentence}` };
    },
  });
}

describe("createConnectFetchHandler", () => {
  it("dispatches unary Connect POST requests and returns null for unknown paths", async () => {
    const handler = createConnectFetchHandler(createEchoRouter());

    const matched = await handler(
      new Request("https://example.test/example.v1.EchoService/Say", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sentence: "hello" }),
      }),
    );
    expect(matched).not.toBeNull();
    expect(matched!.status).toBe(200);
    await expect(matched!.json()).resolves.toEqual({ sentence: "default:hello" });

    const missed = await handler(new Request("https://example.test/healthz"));
    expect(missed).toBeNull();
  });

  it("supports idempotent Connect GET requests with query parameters", async () => {
    const handler = createConnectFetchHandler(createEchoRouter());
    const message = encodeURIComponent(JSON.stringify({ sentence: "hi" }));

    const response = await handler(
      new Request(
        `https://example.test/example.v1.EchoService/Ping?connect=v1&encoding=json&message=${message}`,
        { method: "GET" },
      ),
    );
    expect(response).not.toBeNull();
    expect(response!.status).toBe(200);
    await expect(response!.json()).resolves.toEqual({ sentence: "pong:hi" });
  });

  it("strips a normalized requestPathPrefix and ignores paths outside it", async () => {
    const handler = createConnectFetchHandler(createEchoRouter(), {
      requestPathPrefix: "/rpc/",
    });

    const matched = await handler(
      new Request("https://example.test/rpc/example.v1.EchoService/Say", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sentence: "prefixed" }),
      }),
    );
    expect(matched).not.toBeNull();
    expect(matched!.status).toBe(200);
    await expect(matched!.json()).resolves.toEqual({ sentence: "default:prefixed" });

    const unprefixed = await handler(
      new Request("https://example.test/example.v1.EchoService/Say", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sentence: "nope" }),
      }),
    );
    expect(unprefixed).toBeNull();
  });

  it("populates contextValues from options and allows per-call override", async () => {
    const handler = createConnectFetchHandler(createEchoRouter(), {
      contextValues: (request) =>
        createContextValues().set(requestTagKey, request.headers.get("x-tag") ?? "missing"),
    });

    const fromOption = await handler(
      new Request("https://example.test/example.v1.EchoService/Say", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-tag": "from-header" },
        body: JSON.stringify({ sentence: "a" }),
      }),
    );
    await expect(fromOption!.json()).resolves.toEqual({ sentence: "from-header:a" });

    const fromOverride = await handler(
      new Request("https://example.test/example.v1.EchoService/Say", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-tag": "from-header" },
        body: JSON.stringify({ sentence: "b" }),
      }),
      createContextValues().set(requestTagKey, "override"),
    );
    await expect(fromOverride!.json()).resolves.toEqual({ sentence: "override:b" });
  });

  it("drains the incoming request stream before Connect when bufferRequestBody is true", async () => {
    const handler = createConnectFetchHandler(createEchoRouter(), {
      bufferRequestBody: true,
    });

    const request = new Request("https://example.test/example.v1.EchoService/Unimplemented", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sentence: "drain-me" }),
    });

    const response = await handler(request);
    expect(response).not.toBeNull();
    expect(response!.status).toBe(501);
    expect(request.bodyUsed).toBe(true);
  });

  it("lazily initializes a router factory once on first request", async () => {
    const factory = vi.fn(() => createEchoRouter());
    const handler = createConnectFetchHandler(factory);

    expect(factory).not.toHaveBeenCalled();

    const first = await handler(
      new Request("https://example.test/example.v1.EchoService/Say", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sentence: "one" }),
      }),
    );
    const second = await handler(
      new Request("https://example.test/example.v1.EchoService/Say", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sentence: "two" }),
      }),
    );

    expect(factory).toHaveBeenCalledTimes(1);
    await expect(first!.json()).resolves.toEqual({ sentence: "default:one" });
    await expect(second!.json()).resolves.toEqual({ sentence: "default:two" });
  });
});
