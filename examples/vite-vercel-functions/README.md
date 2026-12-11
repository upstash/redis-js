# Vite + Vercel Functions with Upstash Redis

A React app built with Vite and hosted on Vercel, with a Vercel Function in `api/` that counts page views in Upstash Redis.

Redis is only called from server code. The browser calls `/api/...` and never
sees the Upstash token. Don't give the Redis variables a `VITE_` prefix: Vite
writes `VITE_` variables into the browser bundle.

- [`api/views.ts`](./api/views.ts): the function behind `GET /api/views`.
- [`src/App.tsx`](./src/App.tsx): fetches and shows the view count.

The full guide is in [Upstash Redis with Vite](https://upstash.com/docs/redis/quickstarts/vite).

## Setup

Create a Redis database in the [Upstash Console](https://console.upstash.com)
and copy its REST URL and token from the **Connect** section.

```shell
git clone https://github.com/upstash/redis-js.git
cd redis-js/examples/vite-vercel-functions
npm install
cp .env.example .env   # then fill in the two values
```

## Run

```shell
npx vercel dev
```

The first run asks you to log in and link a Vercel project. `vercel dev` runs Vite and the function together and reads `.env`. Open the URL it prints.

## Deploy

Run `npx vercel deploy`, and add `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` in your Vercel project under **Settings > Environment Variables**, or install Upstash from the Vercel Marketplace. `Redis.fromEnv()` also reads the `KV_REST_API_URL` and `KV_REST_API_TOKEN` variables that the Marketplace integration sets.
