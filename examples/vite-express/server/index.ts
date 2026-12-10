import { existsSync } from "node:fs";
import path from "node:path";
import express from "express";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

const app = express();
app.use(express.json());

// Behind a proxy, set TRUST_PROXY to the number of proxies in front so that
// req.ip is the client's address. Leave it unset when Node is exposed directly,
// or any client could pick its own IP with an X-Forwarded-For header.
const trustProxy = process.env.TRUST_PROXY;
if (trustProxy) {
  app.set("trust proxy", /^\d+$/.test(trustProxy) ? Number(trustProxy) : trustProxy);
}

const redis = Redis.fromEnv();

// 5 chat messages per IP address per minute
const ratelimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(5, "60 s"),
  prefix: "ratelimit:chat",
});

app.get("/api/views", async (_req, res) => {
  const views = await redis.incr("views");
  res.json({ views });
});

app.post("/api/chat", async (req, res) => {
  const { success, limit, remaining, reset } = await ratelimit.limit(
    req.ip ?? "anonymous",
  );

  res.set({
    "X-RateLimit-Limit": String(limit),
    "X-RateLimit-Remaining": String(remaining),
    "X-RateLimit-Reset": String(reset),
  });

  if (!success) {
    res.set("Retry-After", String(Math.ceil((reset - Date.now()) / 1000)));
    return res.status(429).json({ error: "Too many requests" });
  }

  // Call your LLM or do the expensive work here
  res.json({ reply: `You said: ${req.body?.message}` });
});

app.all("/api/{*path}", (_req, res) => {
  res.status(404).json({ error: "Not found" });
});

// After `npm run build`, the same server also serves the built Vite app.
// Paths are relative to the working directory, which `npm start` sets to this folder.
const dist = path.resolve("dist");
if (existsSync(dist)) {
  app.use(express.static(dist));
  app.get("/{*path}", (_req, res) => res.sendFile(path.join(dist, "index.html")));
}

const port = Number(process.env.PORT ?? 3001);
app.listen(port, () => {
  console.log(`API listening on http://localhost:${port}`);
});
