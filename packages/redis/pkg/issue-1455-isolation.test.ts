import { expect, test } from "bun:test";
import { createAutoPipelineProxy } from "./auto-pipeline";
import type { Requester } from "./http";
import { Redis } from "./redis";

test("a WRONGTYPE reply leaves confirmed writes and later batches intact", async () => {
  let release!: () => void;
  let started!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  const dispatched = new Promise<void>((resolve) => {
    started = resolve;
  });
  const batches: unknown[] = [];
  const client = {
    async request({ body }: { body: unknown }) {
      batches.push(body);
      if (batches.length === 1) {
        started();
        await pending;
        return [{ result: 1 }, { error: "WRONGTYPE" }, { result: "1" }];
      }
      return [{ result: 2 }];
    },
  } as unknown as Requester;
  const redis = createAutoPipelineProxy(new Redis(client));
  const first = redis.incr("k");
  const wrongType = redis.hmget("k", "field");
  const read = redis.get("k");
  await dispatched;
  const next = redis.incr("k");
  release();
  const outcomes = await Promise.allSettled([first, wrongType, read, next]);
  expect(outcomes[0]).toEqual({ status: "fulfilled", value: 1 });
  expect(outcomes[1]).toMatchObject({
    status: "rejected",
    reason: expect.objectContaining({ message: "Command failed: WRONGTYPE" }),
  });
  expect(outcomes[2]).toEqual({ status: "fulfilled", value: 1 });
  expect(outcomes[3]).toEqual({ status: "fulfilled", value: 2 });
  expect(batches).toEqual([
    [
      ["incr", "k"],
      ["hmget", "k", "field"],
      ["get", "k"],
    ],
    [["incr", "k"]],
  ]);
});
