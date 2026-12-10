import path from "node:path";
import express from "express";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

const app = express();
app.set("trust proxy", 1);
app.use(express.json());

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
  res.json({ reply: `You said: ${req.body.message}` });
});

// In production, the same server also serves the built Vite app
if (process.env.NODE_ENV === "production") {
  const dist = path.resolve("dist");
  app.use(express.static(dist));
  app.get("/{*path}", (_req, res) => res.sendFile(path.join(dist, "index.html")));
}

const port = Number(process.env.PORT ?? 3001);
app.listen(port, () => {
  console.log(`API listening on http://localhost:${port}`);
});
