import { Redis } from "@upstash/redis";
import { connection } from "next/server";

const redis = Redis.fromEnv();

export default async function Home() {
  // Render on every request instead of at build time
  await connection();

  const count = await redis.incr("counter");
  return (
    <main className="mx-auto max-w-[640px] px-6 py-16">
      <h1 className="text-2xl font-semibold">Next.js on AWS with SST</h1>
      <p className="mt-2 text-neutral-600 dark:text-neutral-400">
        Every page load runs <code>INCR counter</code> on Upstash Redis from a Server Component.
      </p>
      <section className="mt-8 rounded-md border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-neutral-900">
        <h2 className="text-sm text-neutral-600 dark:text-neutral-400">Counter</h2>
        <p className="mt-1 text-5xl font-semibold tabular-nums">{count}</p>
      </section>
    </main>
  )
}
