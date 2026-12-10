import { existsSync } from "node:fs";
import { serve } from "@hono/node-server";
import { getConnInfo } from "@hono/node-server/conninfo";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono, type Context } from "hono";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

const app = new Hono();
const redis = Redis.fromEnv();

// 5 chat messages per IP address per minute
const ratelimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(5, "60 s"),
  prefix: "ratelimit:chat",
});

// Behind a proxy, set TRUST_PROXY to the number of proxies in front: the client
// IP is then read from X-Forwarded-For, that many entries from the right. Leave
// it unset when Node is exposed directly, or any client could pick its own IP.
const trustedProxies = Number(process.env.TRUST_PROXY ?? 0);

function clientIp(c: Context) {
  const forwardedFor = c.req.header("x-forwarded-for");
  if (trustedProxies > 0 && forwardedFor) {
    const ips = forwardedFor.split(",").map((ip) => ip.trim());
    return ips[Math.max(ips.length - trustedProxies, 0)];
  }
  return getConnInfo(c).remote.address ?? "anonymous";
}

app.get("/api/views", async (c) => {
  const views = await redis.incr("views");
  return c.json({ views });
});

app.post("/api/chat", async (c) => {
  const { success, limit, remaining, reset } = await ratelimit.limit(clientIp(c));

  c.header("X-RateLimit-Limit", String(limit));
  c.header("X-RateLimit-Remaining", String(remaining));
  c.header("X-RateLimit-Reset", String(reset));

  if (!success) {
    c.header("Retry-After", String(Math.ceil((reset - Date.now()) / 1000)));
    return c.json({ error: "Too many requests" }, 429);
  }

  const body = await c.req.json<{ message?: string }>().catch(() => null);
  if (!body) {
    return c.json({ error: "Expected a JSON body" }, 400);
  }

  // Call your LLM or do the expensive work here
  return c.json({ reply: `You said: ${body.message}` });
});

app.all("/api/*", (c) => c.json({ error: "Not found" }, 404));

// After `npm run build`, the same server also serves the built Vite app.
// Paths are relative to the working directory, which `npm start` sets to this folder.
if (existsSync("dist")) {
  app.use("/*", serveStatic({ root: "./dist" }));
  app.get("/*", serveStatic({ path: "./dist/index.html" }));
}

serve({ fetch: app.fetch, port: Number(process.env.PORT ?? 3001) }, (info) => {
  console.log(`API listening on http://localhost:${info.port}`);
});
