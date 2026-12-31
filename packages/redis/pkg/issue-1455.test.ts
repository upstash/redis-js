import { describe, expect, test } from "bun:test";
import http from "node:http";
import { Redis } from "../platforms/nodejs";

describe("issue 1455", () => {
  test("returns the value written by a concurrent set", async () => {
    const store = new Map<string, string>([["race", "old"]]);
    const server = http.createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (chunk) => chunks.push(chunk));
      req.on("end", () => {
        void (async () => {
          const commands = JSON.parse(Buffer.concat(chunks).toString()) as string[][];
          if (commands.some((command) => command[0] === "set")) {
            await new Promise((resolve) => setTimeout(resolve, 40));
          }
          const results = commands.map((command) => {
            const [name, key, value] = command;
            if (name === "set") {
              store.set(key, value);
              return "OK";
            }
            if (name === "get") {
              return store.has(key) ? store.get(key) : null;
            }
            throw new Error(`unsupported command ${name}`);
          });
          res.writeHead(200, { "content-type": "application/json" });
          res.end(JSON.stringify(results.map((result) => ({ result }))));
        })().catch((error) => {
          res.statusCode = 500;
          res.end(String(error));
        });
      });
    });

    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("server did not bind a port");
    }

    try {
      const redis = new Redis({
        url: `http://127.0.0.1:${address.port}`,
        token: "test-token",
        enableTelemetry: false,
        enableAutoPipelining: true,
        keepAlive: false,
      });
      const [, value] = await Promise.all([redis.set("race", "v1"), redis.get("race")]);
      expect(value).toBe("v1");
      expect(store.get("race")).toBe("v1");
    } finally {
      server.closeAllConnections();
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve()))
      );
    }
  });
});
