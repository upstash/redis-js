import { Redis } from "@upstash/redis";

const redis = Redis.fromEnv();

export default {
  async fetch() {
    const views = await redis.incr("views");
    return Response.json({ views });
  },
};
