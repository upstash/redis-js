# Vite + Express with Upstash Redis

A React app built with Vite and a Express API server. The server counts page views with Upstash Redis and rate limits a chat endpoint with `@upstash/ratelimit` (5 messages per IP per minute).

Redis is only called from server code. The browser calls `/api/...` and never
sees the Upstash token. Don't give the Redis variables a `VITE_` prefix: Vite
writes `VITE_` variables into the browser bundle.

- [`server/index.ts`](./server/index.ts): the API (`GET /api/views`, `POST /api/chat`) and, in production, the built app.
- [`vite.config.ts`](./vite.config.ts): forwards `/api` from the Vite dev server to the API on port 3001.
- [`src/App.tsx`](./src/App.tsx): shows the view count and handles `429` responses.

The full guide is in [Upstash Redis with Vite](https://upstash.com/docs/redis/quickstarts/vite) and [Rate Limiting a Vite App](https://upstash.com/docs/redis/sdks/ratelimit-ts/vite).

## Setup

Create a Redis database in the [Upstash Console](https://console.upstash.com)
and copy its REST URL and token from the **Connect** section.

```shell
git clone https://github.com/upstash/redis-js.git
cd redis-js/examples/vite-express
npm install
cp .env.example .env   # then fill in the two values
```

## Run

```shell
npm run dev
```

Open http://localhost:5173. Vite serves the app and forwards `/api` to the server.

```shell
curl http://localhost:5173/api/views
# {"views":1}
```

## Deploy

`npm run build` builds the app into `dist/`, and `npm start` runs one server for the API and the app on `PORT` (default 3001). Set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` on your host (Render, Railway, Fly.io, a VPS or a container).

Behind a proxy or load balancer (Render, Railway, Fly), set `TRUST_PROXY` to the number of proxies in front (usually 1). Leave it unset when Node is exposed directly: otherwise any client can send `X-Forwarded-For` and pick its own IP.
