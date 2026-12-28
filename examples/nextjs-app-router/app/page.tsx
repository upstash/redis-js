import { Redis } from "@upstash/redis";
import { connection } from "next/server";

const redis = Redis.fromEnv();

export default async function Home() {
  // Render on every request instead of at build time
  await connection();

  const count = await redis.incr("counter");
  return (
    <div className="flex h-screen w-screen items-center justify-center">
      <h1 className="text-4xl font-bold">Counter: {count}</h1>
    </div>
  )
}
