# Cloudflare Worker Typescript Example

This example uses
[Wrangler](https://developers.cloudflare.com/workers/wrangler/) to create a
typescript worker

## How to use

1. Clone and install the example

```bash
git clone https://github.com/upstash/redis-js.git
cd redis-js/examples/cloudflare-workers-with-typescript
npm install
```

2. Create a free Database on [upstash.com](https://console.upstash.com/redis)
3. Copy `.dev.vars.example` to `.dev.vars` and fill in `UPSTASH_REDIS_REST_URL`
   and `UPSTASH_REDIS_REST_TOKEN`
4. Start the development server

```bash
npm run start
```

5. Open your browser at [localhost:8787](http://localhost:8787)

## Deploy

```bash
npm run deploy
npx wrangler secret put UPSTASH_REDIS_REST_URL
npx wrangler secret put UPSTASH_REDIS_REST_TOKEN
```
