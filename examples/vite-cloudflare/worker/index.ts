import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis/cloudflare";

interface Env {
  UPSTASH_REDIS_REST_URL: string;
  UPSTASH_REDIS_REST_TOKEN: string;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const redis = Redis.fromEnv(env);

    if (url.pathname === "/api/views") {
      const views = await redis.incr("views");
      return Response.json({ views });
    }

    if (url.pathname === "/api/chat" && request.method === "POST") {
      // 5 chat messages per IP address per minute
      const ratelimit = new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(5, "60 s"),
        prefix: "ratelimit:chat",
      });

      const ip = request.headers.get("cf-connecting-ip") ?? "anonymous";
      const { success, limit, remaining, reset, pending } = await ratelimit.limit(ip);
      ctx.waitUntil(pending);

      const headers = {
        "X-RateLimit-Limit": String(limit),
        "X-RateLimit-Remaining": String(remaining),
        "X-RateLimit-Reset": String(reset),
      };

      if (!success) {
        return Response.json(
          { error: "Too many requests" },
          {
            status: 429,
            headers: {
              ...headers,
              "Retry-After": String(Math.ceil((reset - Date.now()) / 1000)),
            },
          },
        );
      }

      const { message } = await request.json<{ message: string }>();
      // Call your LLM or do the expensive work here
      return Response.json({ reply: `You said: ${message}` }, { headers });
    }

    return new Response(null, { status: 404 });
  },
} satisfies ExportedHandler<Env>;
