import { serve } from "@hono/node-server";
import { getConnInfo } from "@hono/node-server/conninfo";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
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

app.get("/api/views", async (c) => {
  const views = await redis.incr("views");
  return c.json({ views });
});

app.post("/api/chat", async (c) => {
  const ip = getConnInfo(c).remote.address ?? "anonymous";
  const { success, limit, remaining, reset } = await ratelimit.limit(ip);

  c.header("X-RateLimit-Limit", String(limit));
  c.header("X-RateLimit-Remaining", String(remaining));
  c.header("X-RateLimit-Reset", String(reset));

  if (!success) {
    c.header("Retry-After", String(Math.ceil((reset - Date.now()) / 1000)));
    return c.json({ error: "Too many requests" }, 429);
  }

  const { message } = await c.req.json<{ message: string }>();
  // Call your LLM or do the expensive work here
  return c.json({ reply: `You said: ${message}` });
});

// In production, the same server also serves the built Vite app
if (process.env.NODE_ENV === "production") {
  app.use("/*", serveStatic({ root: "./dist" }));
  app.get("/*", serveStatic({ path: "./dist/index.html" }));
}

serve({ fetch: app.fetch, port: Number(process.env.PORT ?? 3001) }, (info) => {
  console.log(`API listening on http://localhost:${info.port}`);
});
