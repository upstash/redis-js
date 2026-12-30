import type { InferGetServerSidePropsType, GetServerSideProps } from 'next'
import Head from 'next/head'
import { Redis } from "@upstash/redis";

const redis = Redis.fromEnv();

export const getServerSideProps = (async () => {
  const count = await redis.incr("counter");
  return { props: { count } }
}) satisfies GetServerSideProps<{ count: number }>

export default function Home({
  count,
}: InferGetServerSidePropsType<typeof getServerSideProps>) {
  return (
    <main className="mx-auto max-w-[640px] px-6 py-16">
      <Head>
        <title>Next.js Pages Router and Upstash Redis</title>
      </Head>
      <h1 className="text-2xl font-semibold">Next.js Pages Router</h1>
      <p className="mt-2 text-neutral-600 dark:text-neutral-400">
        Every page load runs <code>INCR counter</code> on Upstash Redis in <code>getServerSideProps</code>.
      </p>
      <section className="mt-8 rounded-md border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-neutral-900">
        <h2 className="text-sm text-neutral-600 dark:text-neutral-400">Counter</h2>
        <p className="mt-1 text-5xl font-semibold tabular-nums">{count}</p>
      </section>
    </main>
  )
}
