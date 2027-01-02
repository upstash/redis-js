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

## Troubleshooting

**Invalid protocol during setup.** Use the REST endpoint from the database
console. A Redis connection string starting with `redis://` or `rediss://`
belongs to a TCP client. If you use `Redis.fromEnv()` in Node.js, set
`UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` in the running
process. If you inject configuration yourself, read the same variable names
you defined. Check the URL scheme without logging the endpoint or token.

**An object looks empty after SET.** JSON serialization omits properties
whose values are `undefined`. For example, `JSON.stringify({ name: undefined })`
produces `"{}"`. Validate required properties before writing. With `nx: true`,
an existing key also prevents a new value from being stored. Check the reply
before assuming a write succeeded.

```ts
async function createProfile(redis: Redis, key: string, name: string) {
  if (typeof name !== "string" || !name.trim()) {
    throw new Error("A name is required");
  }
  const reply = await redis.set(key, { name }, { nx: true, ex: 86400 });
  return reply === "OK" ? "created" : "already exists";
}
```

If the client retries after a lost reply, a later NX attempt can find the
key created by the first attempt. Verify ownership separately when it matters.
Await the operation before the request handler returns. A transport error
can leave the write outcome unknown. Check the stored state before retrying.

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
2. **Changeset** workflow runs on push to `main`. If changesets are pending, it opens a "Version Packages" PR. When that PR is merged, the workflow runs again, publishes git tags, creates GitHub releases, and publishes the released packages to npm under the `latest` tag

### Canary Release

1. Trigger the **Canary Release** workflow manually from the Actions tab, selecting the package
2. It creates a snapshot version (`x.y.z-canary-{timestamp}-{commit}`) and a GitHub prerelease, then publishes to npm under the `canary` tag

### CI Tests

The **Tests** workflow (unit tests, lint, build, and example integration tests) runs on every pull request, push to `main`, and daily schedule. It publishes a `ci` version of `@upstash/redis` for the deployed tests, so it does not run for pull requests from forks. Those only run **Lint**.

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
