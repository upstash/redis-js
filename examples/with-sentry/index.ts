import * as Sentry from "@sentry/node";
import { Redis } from "@upstash/redis";

Sentry.init({
  dsn: process.env.SENTRY_DSN,
  tracesSampleRate: 1,
});

const redis = Redis.fromEnv();

redis.use(async (req, next) => {
  console.log("req", JSON.stringify(req, null, 2));

  Sentry.addBreadcrumb({
    type: "query",
    category: "upstash.started",
    level: "info",
    data: req,
  });

  const res = await Sentry.startSpan(
    {
      op: "redis.upstash",
      name: "upstash redis request",
      // Only record the request inside an existing trace, like a child span.
      onlyIfParent: true,
      attributes: { "db.system": "redis", "db.statement": JSON.stringify(req.body) },
    },
    () => next(req)
  );
  console.log("res", JSON.stringify(res, null, 2));
  return res;
});

async function main() {
  await redis.set("foo", Math.random());
  const res = await redis.get("foo");
  console.log(res);
}

// The Redis spans need a parent span, see `onlyIfParent` above.
await Sentry.startSpan({ op: "example", name: "upstash redis example" }, main);
await Sentry.flush();
