import { describe, test, expect } from "bun:test";
import { Redis } from "../platforms/nodejs";
import { serve } from "bun";
import { GetCommand } from "./commands/get";
import { SetCommand } from "./commands/set";
import { SubscribeCommand } from "./commands/subscribe";
import { UpstashError, UpstashJSONParseError } from "./error";
import type { UpstashRequest } from "./http";
import { HttpClient } from "./http";

const MOCK_SERVER_PORT = 8080;
const SERVER_URL = `http://localhost:${MOCK_SERVER_PORT}`;

/**
 * Replaces global fetch with one that throws `failures` times before succeeding and
 * records the headers of every attempt.
 */
const withMockFetch = async (
  failures: number,
  run: (calls: Record<string, string>[]) => Promise<void>
) => {
  const calls: Record<string, string>[] = [];
  const originalFetch = globalThis.fetch;
  let attempt = 0;
  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    // copy headers since the same object is mutated between attempts
    calls.push({ ...(init?.headers as Record<string, string>) });
    if (attempt++ < failures) {
      throw new Error("simulated network error");
    }
    return new Response(JSON.stringify({ result: "OK" }), { status: 200 });
  }) as typeof fetch;
  try {
    await run(calls);
  } finally {
    globalThis.fetch = originalFetch;
  }
};

describe("http", () => {
  test("should terminate after sleeping 5 times", async () => {
    // init a cient which will always get errors
    const redis = new Redis({
      url: undefined,
      token: "non-existent",
      // set retry explicitly
      retry: {
        retries: 5,
        backoff: (retryCount) => Math.exp(retryCount) * 50,
      },
    });

    // get should take 4.287 seconds and terminate before the timeout.
    const throws = () => Promise.race([redis.get("foo"), new Promise((r) => setTimeout(r, 4500))]);

    // if the Promise.race doesn't throw, that means the retries took longer than 4.5s
    expect(throws).toThrow("fetch() URL is invalid");
  });

  test("should throw on request timeouts", async () => {
    const server = serve({
      async fetch(request) {
        const body = await request.text();

        if (body.includes("zed")) {
          return new Response(JSON.stringify({ result: '"zed-result"' }), { status: 200 });
        }

        await new Promise((resolve) => setTimeout(resolve, 5000));
        return new Response("Hello World");
      },
      port: MOCK_SERVER_PORT,
    });

    const redis = new Redis({
      url: SERVER_URL,
      token: "non-existent",
      signal: () => AbortSignal.timeout(1000), // set a timeout of 1 second
      // set to false since mock server doesn't return a response
      // for a pipeline. If you want to test pipelining, you can set it to true
      // and make the mock server return a pipeline response.
      enableAutoPipelining: false,
    });

    try {
      await expect(redis.get("foo")).rejects.toThrow("The operation timed out.");
      await expect(redis.get("bar")).rejects.toThrow("The operation timed out.");
      await expect(redis.get("zed")).resolves.toBe("zed-result");
    } catch (error) {
      server.stop(true);
      throw error;
    } finally {
      server.stop(true);
    }

    try {
      await redis.get("foo");
      throw new Error("Expected to throw");
    } catch (error) {
      expect((error as Error).name).toBe("TimeoutError");
    }
  });

  test("should throw UpstashJSONParseError on non-JSON success response", async () => {
    const server = serve({
      async fetch() {
        return new Response("OK-PLAIN", {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      },
      port: MOCK_SERVER_PORT,
    });

    const redis = new Redis({
      url: SERVER_URL,
      token: "non-existent",
      enableAutoPipelining: false,
    });

    try {
      await expect(redis.get("foo")).rejects.toThrow(UpstashJSONParseError);
    } finally {
      server.stop(true);
    }
  });

  test("should throw UpstashJSONParseError on non-JSON error response", async () => {
    const body =
      "This is a very long error message that contains detailed information about what went wrong during the request. It includes stack traces, debugging information, and other relevant details that help developers understand the issue. This message is intentionally made longer than 200 characters to test the truncation functionality in the UpstashJSONParseError class. The truncation should show only the first 200 characters followed by three dots.";
    const server = serve({
      async fetch() {
        return new Response(body, {
          status: 500,
          headers: { "content-type": "text/plain" },
        });
      },
      port: MOCK_SERVER_PORT,
    });

    const redis = new Redis({
      url: SERVER_URL,
      token: "non-existent",
      enableAutoPipelining: false,
    });

    try {
      const error = await redis.get("foo").catch((error_) => error_);
      expect(error).toBeInstanceOf(UpstashJSONParseError);

      const { message, cause } = error as UpstashJSONParseError;
      const truncatedBody = body.length > 200 ? body.slice(0, 200) + "..." : body;
      expect(message).toContain(`Unable to parse response body: ${truncatedBody}`);
      expect(cause).toBeDefined();
    } finally {
      server.stop(true);
    }
  });

  test("should parse JSON success response", async () => {
    const server = serve({
      async fetch() {
        return new Response(JSON.stringify({ result: "json-ok" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      },
      port: MOCK_SERVER_PORT,
    });

    const redis = new Redis({
      url: SERVER_URL,
      token: "non-existent",
      enableAutoPipelining: false,
    });

    try {
      await expect(redis.get("foo")).resolves.toBe("json-ok");
    } finally {
      server.stop(true);
    }
  });

  test("should handle streaming data split across two chunks", async () => {
    const receivedMessages: string[] = [];

    const server = serve({
      async fetch() {
        // Create a ReadableStream that sends a data line split across two chunks
        const stream = new ReadableStream({
          start(controller) {
            // First chunk: partial data line
            const encoder = new TextEncoder();
            controller.enqueue(encoder.encode('data: {"id":"msg1","co'));

            // Simulate a small delay between chunks
            setTimeout(() => {
              // Second chunk: rest of the data line plus newline
              controller.enqueue(encoder.encode('ntent":"hello"}\n'));

              // Send another complete message to verify buffer is properly cleared
              controller.enqueue(encoder.encode('data: {"id":"msg2","content":"world"}\n'));

              controller.close();
            }, 10);
          },
        });

        return new Response(stream, {
          status: 200,
          headers: { "content-type": "text/event-stream" },
        });
      },
      port: MOCK_SERVER_PORT,
    });

    const client = new HttpClient({
      baseUrl: SERVER_URL,
      headers: { authorization: "Bearer test-token" },
      retry: false,
    });

    try {
      // Make a request with event stream support
      await client.request({
        body: ["SUBSCRIBE", "test-channel"],
        headers: { Accept: "text/event-stream" },
        onMessage: (data) => {
          receivedMessages.push(data);
        },
        isStreaming: true,
      });

      // Wait for the stream to process both chunks
      await new Promise((resolve) => setTimeout(resolve, 100));

      // Verify that both messages were received correctly
      expect(receivedMessages).toHaveLength(2);
      expect(receivedMessages[0]).toBe('{"id":"msg1","content":"hello"}');
      expect(receivedMessages[1]).toBe('{"id":"msg2","content":"world"}');
    } finally {
      server.stop(true);
    }
  });

  describe("mergeTelemetry", () => {
    test("appends distinct values", () => {
      const client = new HttpClient({
        baseUrl: SERVER_URL,
        headers: { authorization: "Bearer test-token" },
      });

      client.mergeTelemetry({ sdk: "@upstash/redis@1.0.0", runtime: "node@v20" });
      client.mergeTelemetry({ sdk: "@upstash/ratelimit@2.0.0" });

      expect(client.headers["Upstash-Telemetry-Sdk"]).toBe(
        "@upstash/redis@1.0.0,@upstash/ratelimit@2.0.0"
      );
      expect(client.headers["Upstash-Telemetry-Runtime"]).toBe("node@v20");
    });

    test("does not duplicate values on repeated calls", () => {
      const client = new HttpClient({
        baseUrl: SERVER_URL,
        headers: { authorization: "Bearer test-token" },
      });

      client.mergeTelemetry({ sdk: "@upstash/redis@1.0.0", platform: "vercel" });
      client.mergeTelemetry({ sdk: "@upstash/ratelimit@2.0.0" });
      client.mergeTelemetry({ sdk: "@upstash/ratelimit@2.0.0", platform: "vercel" });

      expect(client.headers["Upstash-Telemetry-Sdk"]).toBe(
        "@upstash/redis@1.0.0,@upstash/ratelimit@2.0.0"
      );
      expect(client.headers["Upstash-Telemetry-Platform"]).toBe("vercel");
    });

    test("keeps distinct versions of the same sdk", () => {
      const client = new HttpClient({
        baseUrl: SERVER_URL,
        headers: { authorization: "Bearer test-token" },
      });

      client.mergeTelemetry({ sdk: "@upstash/redis@1.0.0" });
      client.mergeTelemetry({ sdk: "@upstash/redis@1.1.0" });

      expect(client.headers["Upstash-Telemetry-Sdk"]).toBe(
        "@upstash/redis@1.0.0,@upstash/redis@1.1.0"
      );
    });

    test("ignores whitespace around existing values", () => {
      const client = new HttpClient({
        baseUrl: SERVER_URL,
        headers: { authorization: "Bearer test-token", "Upstash-Telemetry-Sdk": "sdk-a, sdk-b" },
      });

      client.mergeTelemetry({ sdk: "sdk-b" });

      expect(client.headers["Upstash-Telemetry-Sdk"]).toBe("sdk-a, sdk-b");
    });
  });

  describe("retry configuration", () => {
    test.each([false, { retries: 0 }])(
      "does not retry a network failure with retry: %j",
      async (retry) => {
        await withMockFetch(1, async (calls) => {
          const client = new HttpClient({
            baseUrl: SERVER_URL,
            headers: { authorization: "Bearer test-token" },
            retry,
          });

          await expect(client.request({ body: ["get", "foo"] })).rejects.toThrow(
            "simulated network error"
          );
          expect(calls).toHaveLength(1);
        });
      }
    );

    test("allows the initial request when retries are disabled", async () => {
      await withMockFetch(0, async (calls) => {
        const client = new HttpClient({
          baseUrl: SERVER_URL,
          headers: { authorization: "Bearer test-token" },
          retry: false,
        });

        expect(await client.request({ body: ["get", "foo"] })).toEqual({ result: "OK" });
        expect(calls).toHaveLength(1);
      });
    });
  });

  describe("retry telemetry", () => {
    test("sends Upstash-Telemetry-Retry only on retried attempts", async () => {
      await withMockFetch(2, async (calls) => {
        const client = new HttpClient({
          baseUrl: SERVER_URL,
          headers: { authorization: "Bearer test-token" },
          retry: { retries: 3, backoff: () => 0 },
        });
        client.mergeTelemetry({ sdk: "@upstash/redis@1.0.0" });

        const res = await client.request({ body: ["get", "foo"] });
        expect(res.result).toBe("OK");
        expect(calls).toHaveLength(3);
        expect(calls[0]["Upstash-Telemetry-Retry"]).toBeUndefined();
        expect(calls[1]["Upstash-Telemetry-Retry"]).toBe("1");
        expect(calls[2]["Upstash-Telemetry-Retry"]).toBe("2");

        // the retry counter must not leak into the client's shared headers or the next request
        expect(client.headers["Upstash-Telemetry-Retry"]).toBeUndefined();
        await client.request({ body: ["get", "foo"] });
        expect(calls).toHaveLength(4);
        expect(calls[3]["Upstash-Telemetry-Retry"]).toBeUndefined();
      });
    });

    test("does not send Upstash-Telemetry-Retry when telemetry is disabled", async () => {
      await withMockFetch(1, async (calls) => {
        const client = new HttpClient({
          baseUrl: SERVER_URL,
          headers: { authorization: "Bearer test-token" },
          retry: { retries: 2, backoff: () => 0 },
        });

        const res = await client.request({ body: ["get", "foo"] });
        expect(res.result).toBe("OK");
        expect(calls).toHaveLength(2);
        for (const headers of calls) {
          expect(headers["Upstash-Telemetry-Retry"]).toBeUndefined();
        }
      });
    });

    test("is sent by the Redis client together with the other telemetry headers", async () => {
      await withMockFetch(1, async (calls) => {
        const redis = new Redis({
          url: SERVER_URL,
          token: "test-token",
          enableAutoPipelining: false,
          retry: { retries: 2, backoff: () => 0 },
        });

        expect(await redis.get("foo")).toBe("OK");
        expect(calls).toHaveLength(2);
        expect(calls[0]["Upstash-Telemetry-Sdk"]).toStartWith("@upstash/redis@");
        expect(calls[0]["Upstash-Telemetry-Retry"]).toBeUndefined();
        expect(calls[1]["Upstash-Telemetry-Sdk"]).toStartWith("@upstash/redis@");
        expect(calls[1]["Upstash-Telemetry-Retry"]).toBe("1");
      });
    });

    test("is not sent by the Redis client when enableTelemetry is false", async () => {
      await withMockFetch(1, async (calls) => {
        const redis = new Redis({
          url: SERVER_URL,
          token: "test-token",
          enableTelemetry: false,
          enableAutoPipelining: false,
          retry: { retries: 2, backoff: () => 0 },
        });

        expect(await redis.get("foo")).toBe("OK");
        expect(calls).toHaveLength(2);
        for (const headers of calls) {
          expect(Object.keys(headers).filter((h) => h.startsWith("Upstash-Telemetry-"))).toEqual(
            []
          );
        }
      });
    });
  });
});

/**
 * Starts a server which counts requests and answers them after `delay` ms. `received` resolves
 * when the first request arrives.
 */
const withSlowServer = async (
  delay: number,
  run: (server: { url: string; requests: () => number; received: Promise<void> }) => Promise<void>
) => {
  let requests = 0;
  let onReceived: (() => void) | undefined;
  const received = new Promise<void>((resolve) => (onReceived = resolve));
  const server = serve({
    port: 0,
    async fetch(request) {
      requests++;
      const body: unknown = await request.json();
      onReceived?.();
      await new Promise((resolve) => setTimeout(resolve, delay));
      const isPipeline = /\/(pipeline|multi-exec)$/.test(request.url);
      return Response.json(
        isPipeline ? (body as unknown[]).map(() => ({ result: "OK" })) : { result: "OK" }
      );
    },
  });
  try {
    await run({ url: `http://localhost:${server.port}`, requests: () => requests, received });
  } finally {
    server.stop(true);
  }
};

const rejection = (promise: Promise<unknown>): Promise<unknown> =>
  promise.then(
    (value) => {
      throw new Error(`Expected a rejection, resolved with ${JSON.stringify(value)}`);
    },
    (error) => error
  );

describe.each([
  ["plain signal", (signal: AbortSignal) => signal],
  ["signal function", (signal: AbortSignal) => () => signal],
])("aborted request with a %s", (_form, toOption) => {
  describe.each([true, false])("enableAutoPipelining: %p", (enableAutoPipelining) => {
    const newRedis = (url: string, controller: AbortController) =>
      new Redis({
        url,
        token: "test-token",
        signal: toOption(controller.signal),
        enableAutoPipelining,
      });

    test("throws when the signal is already aborted", async () => {
      await withSlowServer(0, async ({ url, requests }) => {
        const controller = new AbortController();
        controller.abort();
        const redis = newRedis(url, controller);

        expect(await rejection(redis.get("foo"))).toHaveProperty("name", "AbortError");
        expect(await rejection(redis.del("foo"))).toHaveProperty("name", "AbortError");
        expect(requests()).toBe(0);
      });
    });

    test("throws when aborted in flight, and for later commands", async () => {
      await withSlowServer(5000, async ({ url, requests, received }) => {
        const controller = new AbortController();
        const redis = newRedis(url, controller);

        const first = rejection(redis.get("foo"));
        await received;
        controller.abort();

        expect(await first).toHaveProperty("name", "AbortError");
        expect(await rejection(redis.del("foo"))).toHaveProperty("name", "AbortError");
        expect(requests()).toBe(1);
      });
    });

    test("throws the abort reason", async () => {
      await withSlowServer(0, async ({ url }) => {
        const controller = new AbortController();
        const reason = new Error("page closed");
        controller.abort(reason);

        expect(await rejection(newRedis(url, controller).get("foo"))).toBe(reason);
      });
    });

    test("rejects every command, pipeline and transaction in flight", async () => {
      await withSlowServer(5000, async ({ url, received }) => {
        const controller = new AbortController();
        const redis = newRedis(url, controller);

        const errors = Promise.all(
          [
            redis.get("a"),
            redis.get("b"),
            redis.set("c", 1),
            redis.del("d"),
            redis.hgetall("e"),
            redis.pipeline().get("f").set("g", 1).exec(),
            redis.pipeline().get("f").exec({ keepErrors: true }),
            redis.multi().get("h").set("i", 1).exec(),
          ].map((promise) => rejection(promise))
        );
        await received;
        controller.abort();

        for (const error of await errors) {
          expect(error).toHaveProperty("name", "AbortError");
        }
      });
    });

    test("does not retry when aborted during the backoff", async () => {
      await withSlowServer(0, async ({ url, requests }) => {
        const controller = new AbortController();
        const originalFetch = globalThis.fetch;
        let attempts = 0;
        globalThis.fetch = ((...args: Parameters<typeof fetch>) => {
          if (attempts++ === 0) throw new Error("simulated network error");
          return originalFetch(...args);
        }) as typeof fetch;

        try {
          const redis = new Redis({
            url,
            token: "test-token",
            signal: toOption(controller.signal),
            enableAutoPipelining,
            retry: {
              retries: 3,
              backoff: () => {
                controller.abort();
                return 0;
              },
            },
          });
          expect(await rejection(redis.get("foo"))).toHaveProperty("name", "AbortError");
          // the second attempt is rejected by fetch without reaching the server
          expect(attempts).toBe(2);
          expect(requests()).toBe(0);
        } finally {
          globalThis.fetch = originalFetch;
        }
      });
    });
  });
});

describe("unsubscribe", () => {
  test("does not emit an error while the subscription is still connecting", async () => {
    await withSlowServer(5000, async ({ url, received }) => {
      const subscriber = new Redis({ url, token: "test-token" }).subscribe("channel");
      const errors: Error[] = [];
      subscriber.on("error", (error) => errors.push(error));

      await received;
      await subscriber.unsubscribe(["channel"]);
      await new Promise((resolve) => setTimeout(resolve, 50));

      expect(errors).toEqual([]);
    });
  });
});

const requestedUrl = async (path: string[]) => {
  const originalFetch = globalThis.fetch;
  let url: string | undefined;
  globalThis.fetch = (async (input: unknown) => {
    // resolve the URL the same way fetch does
    url = new URL(String(input)).href;
    return new Response(JSON.stringify({ result: "OK" }), { status: 200 });
  }) as typeof fetch;
  try {
    const client = new HttpClient({
      baseUrl: "https://example.upstash.io",
      headers: { authorization: "Bearer token" },
      retry: false,
    });
    await client.request({ path, body: [] });
  } finally {
    globalThis.fetch = originalFetch;
  }
  return url;
};

describe("request path", () => {
  test("percent-encodes each segment", async () => {
    expect(await requestedUrl(["subscribe", "news", "user:1"])).toBe(
      "https://example.upstash.io/subscribe/news/user%3A1"
    );
  });

  test.each([
    ["../flushall", "..%2Fflushall"],
    ["a/../../del/k", "a%2F..%2F..%2Fdel%2Fk"],
    ["%2e%2e/del/k", "%252e%252e%2Fdel%2Fk"],
    [String.raw`..\del\k`, "..%5Cdel%5Ck"],
    ["a?b=c", "a%3Fb%3Dc"],
    ["a#b", "a%23b"],
    ["a b", "a%20b"],
  ])("keeps %s inside its segment", async (channel, encoded) => {
    expect(await requestedUrl(["subscribe", channel])).toBe(
      `https://example.upstash.io/subscribe/${encoded}`
    );
  });

  test.each([".", ".."])("rejects %s as a segment", async (channel) => {
    await expect(requestedUrl(["subscribe", channel])).rejects.toThrow("request path");
  });
});

const withResponse = async <T>(
  body: string,
  init: ResponseInit,
  run: (redis: Redis, client: HttpClient) => Promise<T>
) => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response(body, init)) as unknown as typeof fetch;
  try {
    const url = "https://example.upstash.io";
    const client = new HttpClient({ baseUrl: url, headers: { authorization: "Bearer token" } });
    return await run(new Redis({ url, token: "token" }), client);
  } finally {
    globalThis.fetch = originalFetch;
  }
};

const rejected = (run: (redis: Redis, client: HttpClient) => Promise<unknown>) =>
  withResponse(JSON.stringify({ error: "ERR refused" }), { status: 400 }, async (...args) => {
    const error = await run(...args).catch((error_) => error_);
    expect(error).toBeInstanceOf(UpstashError);
    return (error as Error).message;
  });

describe("request error messages", () => {
  test("single command", async () => {
    const message = await rejected((_, client) => new SetCommand(["key", "value"]).exec(client));
    expect(message).toBe("ERR refused, command was: SET");
  });

  test("pipeline", async () => {
    const message = await rejected((redis) =>
      redis.pipeline().set("key", "value").json.set("doc", "$", { a: 1 }).exec()
    );
    expect(message).toBe("ERR refused, pipeline of 2 commands: SET, JSON.SET");
  });

  test("pipeline with one command", async () => {
    const message = await rejected((redis) => redis.set("key", "value"));
    expect(message).toBe("ERR refused, pipeline of 1 command: SET");
  });

  test("multi", async () => {
    const message = await rejected((redis) => redis.multi().set("key", "value").get("key").exec());
    expect(message).toBe("ERR refused, transaction of 2 commands: SET, GET");
  });

  test("lists at most 10 commands", async () => {
    const message = await rejected((redis) => {
      const pipeline = redis.pipeline();
      for (let i = 0; i < 500; i++) pipeline.get(`key-${i}`);
      return pipeline.exec();
    });
    expect(message).toBe(
      `ERR refused, pipeline of 500 commands: ${Array.from({ length: 10 }).fill("GET").join(", ")}, ...`
    );
  });

  test("auto-pipelining with two callers", async () => {
    const messages = await withResponse(
      JSON.stringify({ error: "ERR refused" }),
      { status: 400 },
      async (redis) => {
        const results = await Promise.allSettled([
          redis.set("key-a", "value-a"),
          redis.set("key-b", "value-b"),
        ]);
        return results.map((result) => (result as PromiseRejectedResult).reason.message);
      }
    );
    const expected = "ERR refused, pipeline of 2 commands: SET, SET";
    expect(messages).toEqual([expected, expected]);
  });

  test("subscribe", async () => {
    const message = await rejected((_, client) => new SubscribeCommand(["channel"]).exec(client));
    expect(message).toBe("ERR refused, command was: SUBSCRIBE");
  });

  test.each<[string, UpstashRequest, string]>([
    ["no body", {}, ""],
    ["empty body", { body: [] }, ""],
    ["path only", { path: ["set", "key", "value"] }, ", command was: SET"],
    ["string body", { body: "some text" }, ""],
    ["object body", { body: { key: "value" } }, ""],
    ["unexpected name", { body: ["some text", "value"] }, ", command was: UNKNOWN"],
  ])("%s", async (_name, request, suffix) => {
    const message = await rejected((_, client) => client.request(request));
    expect(message).toBe(`ERR refused${suffix}`);
  });

  test("describes a successful response that is not JSON without its content", async () => {
    const error = await withResponse(
      '[{"result":"value-a"},{"result":value-b}]',
      { status: 200, headers: { "content-type": "application/json" } },
      async (_, client) => new GetCommand(["key"]).exec(client).catch((error_) => error_)
    );
    expect(error).toBeInstanceOf(UpstashJSONParseError);
    expect(error.message).toBe(
      "Unable to parse response body: [status 200, application/json, 41 characters]"
    );
    expect(error.cause).toBeUndefined();
  });
});
