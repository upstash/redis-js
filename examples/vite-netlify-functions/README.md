# Vite + Netlify Functions with Upstash Redis

A React app built with Vite and hosted on Netlify, with a Netlify Function that counts page views in Upstash Redis.

Redis is only called from server code. The browser calls `/api/...` and never
sees the Upstash token. Don't give the Redis variables a `VITE_` prefix: Vite
writes `VITE_` variables into the browser bundle.

- [`netlify/functions/views.mts`](./netlify/functions/views.mts): the function, mapped to `/api/views` by its `config.path`.
- [`src/App.tsx`](./src/App.tsx): fetches and shows the view count.

The full guide is in [Upstash Redis with Vite](https://upstash.com/docs/redis/quickstarts/vite).

## Setup

Create a Redis database in the [Upstash Console](https://console.upstash.com)
and copy its REST URL and token from the **Connect** section.

```shell
git clone https://github.com/upstash/redis-js.git
cd redis-js/examples/vite-netlify-functions
npm install
cp .env.example .env   # then fill in the two values
```

## Run

```shell
npx netlify-cli@27 dev
```

`netlify dev` runs Vite and the function together and reads `.env`. Open the URL it prints.

Run the Netlify CLI with `npx` as shown, not as a dependency of this project: netlify-cli 27 fails on startup when it loads this project's TypeScript 7.

## Deploy

Run `npx netlify deploy`, and add `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` under **Project configuration > Environment variables**. Don't put them in `netlify.toml`: functions can't read variables set there.
