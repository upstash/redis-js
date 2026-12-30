# Deploying to Fastly Compute

You can use @upstash/redis in Fastly Compute as it accesses the Redis using REST
calls.

Check [this guide](https://upstash.com/blog/fastly-compute-edge-with-redis) for
step by step instructions.

### Project Setup

```shell
git clone https://github.com/upstash/redis-js.git
cd redis-js/examples/fastly
npm install
```

Create a Redis database in the [Upstash Console](https://console.upstash.com). Replace
`<UPSTASH_REDIS_REST_URL>` in `fastly.toml` and `src/index.js`, and `<UPSTASH_REDIS_REST_TOKEN>` in
`src/index.js`.

### Run

```shell
npm run dev
```

Open http://127.0.0.1:7676.

### Deploy

Replace `<SERVICE_ID>` in `fastly.toml` with the ID of your Fastly service, or remove the line to
create a new service. The service needs a backend named `upstash-db` that points to the hostname of
your database.

```shell
npm run deploy
```
