## Auto Pipeline Example

This Next.js example showcases how Auto Pipelining works.

In the `app/data/redis.ts` file, we define a redis client with `enableAutoPipelining: true`:

```tsx
import { Redis } from '@upstash/redis'

export const LATENCY_LOGGING = true
export const ENABLE_AUTO_PIPELINING = true

const client = Redis.fromEnv({
  latencyLogging: LATENCY_LOGGING,
  enableAutoPipelining: ENABLE_AUTO_PIPELINING
});

export default client;
```

We utilize this client in the `app/data/getUsers.ts` and `app/data/getEvents.ts` files to fetch data from the redis server (if there is no data, we insert data for the purposes of this example):

```tsx
// app/data/getUsers.ts

import client from "./redis"

export async function getUsers() {
  let keys = await client.get<string[]>('users');

  if (!keys) {
    // If no keys found, insert sample data
    keys = ['user:1', 'user:2'];
    await Promise.all([
      client.set('users', keys),
      client.hset('user:1', {'username': 'Adam', 'birthday': '1990-01-01'}),
      client.hset('user:2', {'username': 'Eve', 'birthday': '1980-01-05'}),
    ]);
  }

  const users = await Promise.all(
    keys.map((key) => client.hmget<{username: string, birthday: string}>(key, 'username', 'birthday'))
  );
  return users.filter((user) => user !== null);
}
```

Both `getUsers` and `getEvents` work in a similar way. They first `GET` the list of keys. Then, they call `HMGET` for each of these keys.

We import the `getUsers` and `getEvents` methods in our page `app/components/DataComponent.tsx`:

```tsx
import client from "../data/redis"
import { getEvents } from "../data/getEvents";
import { getUsers } from "../data/getUsers";

const DataComponent = async () => {
  const [ users, events ] = await Promise.all([
    getUsers(),
    getEvents()
  ])

  // @ts-expect-error pipelineCounter is accessible but not available in the type
  const counter = client.pipelineCounter

  return (
    <div>
    ... skipped to keep the README short ...
    </div>
  );
};

export default DataComponent;
```

Thanks to auto pipelining, the `GET` commands from the two methods are sent in a single pipeline call. Then, the four `HMGET` commands are sent in a second pipeline. In the end, six commands are sent with only two pipelines, with minimal overhead for the programmer. (The very first request also inserts the sample data, which takes one more pipeline.)

The page shows the total number of pipelines the client has sent, so the number goes up by two each time you reload.

The client does not auto pipeline commands that can return a large response, such as `SCAN`, `HGETALL` or `SMEMBERS`. It sends each of them in its own request.

### Run

```shell
git clone https://github.com/upstash/redis-js.git
cd redis-js/examples/auto-pipeline
npm install
```

Create a Redis database using [Upstash Console](https://console.upstash.com) or [Upstash CLI](https://github.com/upstash/cli). Copy `.env.example` to `.env` and set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.

Run the app locally with `npm run dev`, check `http://localhost:3000/`
