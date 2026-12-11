import type { Config } from "@netlify/functions";
import { Redis } from "@upstash/redis";

const redis = Redis.fromEnv();

export default async () => {
  const views = await redis.incr("views");
  return Response.json({ views });
};

export const config: Config = { path: "/api/views" };
