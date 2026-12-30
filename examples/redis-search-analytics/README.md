# Redis Search Analytics

A Next.js app that records user events (page views, posts, likes, comments) as JSON in Upstash Redis and queries them with [Redis Search](https://upstash.com/docs/redis/search/introduction).

- [`lib/redis.ts`](./lib/redis.ts): the Redis client and the schema of the event index.
- [`app/api/index/route.ts`](./app/api/index/route.ts): checks and creates the index.
- [`app/api/events/route.ts`](./app/api/events/route.ts): stores events and filters them by session, type, ID and time range.

Posts and events expire after one hour.

## Setup

Create a Redis database in the [Upstash Console](https://console.upstash.com) and copy its REST URL and token.

```bash
git clone https://github.com/upstash/redis-js.git
cd redis-js/examples/redis-search-analytics
npm install
cp .env.example .env.local   # then fill in the two values
```

## Run

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and click **Create Index** in the side panel. The events you trigger on the page then show up in the panel.
