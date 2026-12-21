# Upstash Redis

![npm (scoped)](https://img.shields.io/npm/v/@upstash/redis)
![npm bundle size](https://img.shields.io/bundlejs/size/@upstash/redis)
[![skills.sh](https://skills.sh/b/upstash/skills)](https://skills.sh/upstash/skills/upstash-redis-js)

`@upstash/redis` is an HTTP/REST based Redis client for typescript, built on top
of [Upstash REST API](https://docs.upstash.com/features/restapi).

> [!NOTE]  
> **This project is in GA Stage.**
>
> The Upstash Professional Support fully covers this project. It receives regular updates, and bug fixes. The Upstash team is committed to maintaining and improving its functionality.

It is the only connectionless (HTTP based) Redis client and designed for:

- Serverless functions (AWS Lambda ...)
- Cloudflare Workers (see
  [the example](https://github.com/upstash/upstash-redis/tree/main/examples/cloudflare-workers))
- Fastly Compute@Edge (see
  [the example](https://github.com/upstash/upstash-redis/tree/main/examples/fastly))
- Next.js, Jamstack ...
- Client side web/mobile applications
- WebAssembly
- and other environments where HTTP is preferred over TCP.

See
[the list of APIs](https://upstash.com/docs/redis/overall/rediscompatibility)
supported.

> [!TIP]
> **Need a Redis database fast?** Skip the signup and dashboard — POST to [`https://upstash.com/start-redis`](https://upstash.com/start-redis) to get an endpoint and token in a single HTTP request. The database expires in 72 hours, but you can claim it with your Upstash account to keep it. Especially useful for AI agents that need scratch storage on the fly.

## Quick Start

### Install

#### Node.js

```bash
npm install @upstash/redis
```

#### Deno

```ts
import { Redis } from "https://esm.sh/@upstash/redis";
```

### Create database

If you are using an AI agent, give it this prompt:

```
Read https://upstash.com/get-started.md and set up Upstash,
then create a Redis database and add its credentials to my .env
```

This connects the [Upstash MCP server](https://upstash.com/docs/agent-resources/mcp) and installs the Upstash skills.

To do it by hand instead, create a Redis database in the [Upstash Console](https://console.upstash.com/redis). See [Create an Upstash Redis Database](https://upstash.com/docs/redis/overall/getstarted#1-create-an-upstash-redis-database) in the docs for the steps.

## Basic Usage:

```ts
import { Redis } from "@upstash/redis"

const redis = new Redis({
  url: <UPSTASH_REDIS_REST_URL>,
  token: <UPSTASH_REDIS_REST_TOKEN>,
})

// string
await redis.set('key', 'value');
let data = await redis.get('key');
console.log(data)

await redis.set('key3', 'value3', {ex: 1});

// sorted set
await redis.zadd('scores', { score: 1, member: 'team1' })
data = await redis.zrange('scores', 0, 100 )
console.log(data)

// list
await redis.lpush('elements', 'magnesium')
data = await redis.lrange('elements', 0, 100 )
console.log(data)

// hash
await redis.hset('people', {name: 'joe'})
data = await redis.hget('people', 'name' )
console.log(data)

// sets
await redis.sadd('animals', 'cat')
data  = await redis.spop('animals', 1)
console.log(data)
```

## Short-lived tokens

`token` also accepts a function that returns a token or a promise of one. The
client calls it before every request, so a long-lived client never sends an
expired token. The function should cache the token itself.

For example, with Vercel Marketplace resource tokens from
`@vercel/integrations`, which caches the token and refreshes it before it
expires:

```ts
import { Redis } from "@upstash/redis";
import { getIntegrationToken } from "@vercel/integrations";

const redis = new Redis({
  url: process.env.KV_REST_API_URL,
  token: () => getIntegrationToken("store_…"),
});

// read-only access
const readonlyRedis = new Redis({
  url: process.env.KV_REST_API_URL,
  token: () => getIntegrationToken("store_…", { role: "readonly" }),
});
```

## Troubleshooting

We have a
[dedicated page](https://docs.upstash.com/redis/sdks/javascriptsdk/troubleshooting)
for common problems. If you can't find a solution, please
[open an issue](https://github.com/upstash/upstash-redis/issues/new).

## Docs

See [the documentation](https://upstash.com/docs/redis/sdks/ts/overview) for
details.

## Resources

- [Examples](https://github.com/upstash/redis-js/tree/main/examples) — runnable usage examples across runtimes and frameworks
- [xadd](https://www.xadd.dev/) — engineering blog about Redis
- [Search Upstash Redis docs with AI](https://context7.com/websites/upstash_redis) — query the docs via Context7

## Agent Skills

The [Upstash skills](https://skills.sh/upstash/skills) teach coding agents how to use this SDK and other Upstash products. Install them with:

```bash
npx skills add upstash/skills
```

See the [docs](https://upstash.com/docs/agent-resources/skills) for other ways to install them.

## Release Workflow

### Stable Release

1. Create a changeset (`pnpm changeset`) describing your changes and merge it to `main`
2. **Changeset** workflow runs on push to `main`. If changesets are pending, it opens a "Version Packages" PR. When that PR is merged, the workflow runs again, publishes git tags, creates GitHub releases, and uploads a `release-meta` artifact
3. **Router** workflow detects the Changeset completion via `workflow_run`, downloads the `release-meta` artifact, and calls the **npm Publish** workflow with `prerelease: false` and the resolved version
4. **npm Publish** checks out the released commit, builds, and publishes to npm under the `latest` tag

### Canary Release

1. Trigger the **Canary Release** workflow manually from the Actions tab, selecting the package
2. It creates a snapshot version (`x.y.z-canary.{timestamp}`), creates a GitHub prerelease, and uploads a `release-meta` artifact
3. **Router** picks it up the same way, calling **npm Publish** with `prerelease: true`
4. **npm Publish** publishes to npm under the `canary` tag

### CI Tests

On every pull request, push to `main`, and daily schedule, the **Router** workflow runs the **Tests** workflow (unit tests, lint, build, and example integration tests).

## Contributing

### [Install Bun](https://bun.sh/docs/installation)

### Database

Create a new redis database on [upstash](https://console.upstash.com/) and copy
the url and token

### Running tests

```sh
bun run test
```

### Building

```sh
bun run build
```

### Telemetry

This library sends anonymous telemetry data to help us improve your experience.
We collect the following:

- SDK version
- Platform (Deno, Cloudflare, Vercel)
- Runtime version (node@18.x)
- Retry count of retried requests (to measure retry rates)

You can opt out by setting the `UPSTASH_DISABLE_TELEMETRY` environment variable
to any truthy value.

```sh
UPSTASH_DISABLE_TELEMETRY=1
```

Alternatively, you can pass `enableTelemetry: false` when initializing the Redis client:

```ts
const redis = new Redis({
  // ...,
  enableTelemetry: false,
});
```
