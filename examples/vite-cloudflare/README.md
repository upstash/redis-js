# Vite + Cloudflare Workers with Upstash Redis

A React app and a Worker API in one project with the [Cloudflare Vite plugin](https://developers.cloudflare.com/workers/vite-plugin/). The Worker counts page views with Upstash Redis and rate limits a chat endpoint with `@upstash/ratelimit` (5 messages per IP per minute). Cloudflare serves the app's static files and runs the Worker for `/api` requests.

Redis is only called from server code. The browser calls `/api/...` and never
sees the Upstash token. Don't give the Redis variables a `VITE_` prefix: Vite
writes `VITE_` variables into the browser bundle.

- [`worker/index.ts`](./worker/index.ts): the API (`GET /api/views`, `POST /api/chat`).
- [`cloudflare.config.ts`](./cloudflare.config.ts): the Worker config, with the Redis credentials declared as secrets.
- [`src/App.tsx`](./src/App.tsx): shows the view count and handles `429` responses.

The full guide is in [Upstash Redis with Vite](https://upstash.com/docs/redis/quickstarts/vite) and [Rate Limiting a Vite App](https://upstash.com/docs/redis/sdks/ratelimit-ts/vite).

## Setup

Create a Redis database in the [Upstash Console](https://console.upstash.com)
and copy its REST URL and token from the **Connect** section.

```shell
git clone https://github.com/upstash/redis-js.git
cd redis-js/examples/vite-cloudflare
npm install
cp .dev.vars.example .dev.vars   # then fill in the two values
```

## Run

```shell
npm run dev
```

Open http://localhost:5173. The plugin runs the Worker in the Workers runtime next to the Vite dev server and loads `.dev.vars` for it.

## Deploy

```shell
npm run deploy
```

Then add `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` as secrets to the Worker in the Cloudflare dashboard (**Settings > Variables and Secrets**).
