import { expect, test } from "bun:test";
import { createAutoPipelineProxy, MAX_PIPELINE_SIZE } from "./auto-pipeline";
import { HttpClient } from "./http";
import type { Redis } from "./redis";

const unsafe = [
  ["INCR", "k"],
  ["SET", "k", "v", "NX", "EX", 10],
  ["EXPIRE", "k", 20],
  ["ZADD", "k", "INCR", 1, "m"],
  ["EVAL", "return 1", 0],
  [
    ["GET", "k"],
    ["INCR", "k"],
  ],
  ["unknown", "k"],
];

for (const body of [
  ...unsafe,
  ["GET", "k"],
  [
    ["GET", "k"],
    ["TTL", "k"],
  ],
]) {
  test("lost acknowledgement " + JSON.stringify(body), async () => {
    const original = globalThis.fetch;
    let calls = 0;
    let mutations = 0;
    const safe = !unsafe.includes(body);
    try {
      globalThis.fetch = (async () => {
        if (!safe) mutations++;
        if (++calls === 1) throw new Error("lost ACK");
        return Response.json({ result: 1 });
      }) as unknown as typeof fetch;
      const request = new HttpClient({
        baseUrl: "https://local.invalid",
        headers: { authorization: "Bearer test" },
        retry: { retries: 2, backoff: () => 0 },
      }).request({ body, path: Array.isArray(body[0]) ? ["pipeline"] : [] });
      if (safe) {
        const response = await request;
        expect(response.result).toBe(1);
      } else await expect(request).rejects.toThrow("lost ACK");
      expect(calls).toBe(safe ? 2 : 1);
      expect(mutations).toBe(safe ? 0 : 1);
    } finally {
      globalThis.fetch = original;
    }
  });
}

function fixture() {
  let state = "old";
  const runs: number[] = [];
  let started!: () => void;
  const dispatched = new Promise<void>((resolve) => {
    started = resolve;
  });
  const redis = createAutoPipelineProxy({
    pipeline() {
      const commands: (() => string)[] = [];
      let write = false;
      return {
        get() {
          commands.push(() => state);
        },
        set(_key: string, value: string) {
          write = true;
          commands.push(() => {
            state = value;
            if (value === "fail") throw new Error("lost ACK");
            return "OK";
          });
        },
        async exec() {
          runs.push(commands.length);
          started();
          if (write) await new Promise((resolve) => setTimeout(resolve, 5));
          return commands.map((fn) => ({ result: fn() }));
        },
      };
    },
  } as unknown as Redis);
  return { redis, runs, dispatched };
}

test("issue order survives alternating calls", async () => {
  const { redis, runs } = fixture();
  expect(
    await Promise.all([
      redis.get("k"),
      redis.set("k", "first"),
      redis.get("k"),
      redis.set("k", "last"),
      redis.get("k"),
    ])
  ).toEqual(["old", "OK", "first", "OK", "last"]);
  expect(runs).toEqual([5]);
});

test("ambiguous write rejects queued reads and writes, then queue recovers", async () => {
  const { redis, runs, dispatched } = fixture();
  const failed = redis.set("k", "fail");
  await dispatched;
  const results = await Promise.allSettled([failed, redis.get("k"), redis.set("k", "lost")]);
  expect(results.map((r) => r.status)).toEqual(["rejected", "rejected", "rejected"]);
  expect(runs).toEqual([1]);
  expect(await redis.get<string>("k")).toBe("fail");
});

test("consecutive reads retain their batch cap", async () => {
  const { redis, runs } = fixture();
  await Promise.all(Array.from({ length: MAX_PIPELINE_SIZE + 1 }, () => redis.get("k")));
  expect(runs).toEqual([MAX_PIPELINE_SIZE, 1]);
});

test("a buffered batch cannot escape a preceding transport rejection", async () => {
  let rejectFirst!: (reason: Error) => void;
  let started!: () => void;
  const dispatched = new Promise<void>((resolve) => {
    started = resolve;
  });
  const pending = new Promise<never>((_resolve, reject) => {
    rejectFirst = reject;
  });
  const calls: string[] = [];
  const redis = createAutoPipelineProxy({
    pipeline() {
      let key = "";
      return {
        incr(k: string) {
          key = k;
        },
        exec() {
          calls.push(key);
          if (key === "first") {
            started();
            return pending;
          }
          return Promise.resolve([{ result: 1 }]);
        },
      };
    },
  } as unknown as Redis);
  const first = redis.incr("first");
  await dispatched;
  const lost = new Error("lost ACK");
  rejectFirst(lost);
  // Accepted before the rejection handler runs, but dispatched only after two microtasks.
  const buffered = redis.incr("buffered");
  const settled = Promise.allSettled([first, buffered]);
  const recovered = first.catch(() => redis.incr("recovered"));
  expect(await settled).toEqual([
    { status: "rejected", reason: lost },
    { status: "rejected", reason: lost },
  ]);
  expect(await recovered).toBe(1);
  expect(calls).toEqual(["first", "recovered"]);
});
