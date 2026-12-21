import { describe, expect, test } from "bun:test";
import { Redis as NodeRedis } from "../../platforms/nodejs";
import type { Requester } from "../http";
import { Redis } from "../redis";
import { GeoDistCommand } from "./geo_dist";

const respondWith = (result: unknown) =>
  ({ request: async () => ({ result }) }) as unknown as Requester;

const respondWithQueue = (responses: unknown[]) => {
  let index = 0;
  return {
    request: async () => responses[index++],
  } as unknown as Requester;
};

const abortedClient = (reason: unknown) => {
  const controller = new AbortController();
  controller.abort(reason);
  return new NodeRedis({
    url: "https://example.upstash.io",
    token: "test-token",
    signal: controller.signal,
    enableAutoPipelining: false,
  });
};

describe("GeoDistCommand deserialization", () => {
  test.each<[string, number]>([
    ["0.0000", 0],
    ["545518.8700", 545_518.87],
    ["100.0000", 100],
    ["12.3450", 12.345],
  ])("parses trailing-zero reply %j as number", async (reply, expected) => {
    const res = await new GeoDistCommand(["Sicily", "Palermo", "Catania", "FT"]).exec(
      respondWith(reply)
    );
    expect(res).toBe(expected);
  });

  test("returns numbers through Redis.geodist and preserves null and exact decimals", async () => {
    const redis = new Redis(
      respondWithQueue([
        { result: "0.0000" },
        { result: "545518.8700" },
        { result: "166274.1516" },
        { result: null },
      ])
    );

    expect(await redis.geodist("Sicily", "Palermo", "Palermo")).toBe(0);
    expect(await redis.geodist("Sicily", "Palermo", "Catania", "FT")).toBe(545_518.87);
    expect(await redis.geodist("Sicily", "Palermo", "Catania", "M")).toBe(166_274.1516);
    expect(await redis.geodist("Sicily", "FOO", "BAR")).toBeNull();
  });

  test("returns numbers in a pipeline including keepErrors responses", async () => {
    const redis = new Redis(
      respondWithQueue([
        [{ result: "0.0000" }, { result: "545518.8700" }, { result: null }],
        [
          { result: "545518.8700" },
          { error: "WRONGTYPE Operation against a key holding the wrong kind of value" },
        ],
      ])
    );

    const results = await redis
      .pipeline()
      .geodist("Sicily", "Palermo", "Palermo")
      .geodist("Sicily", "Palermo", "Catania", "FT")
      .geodist("Sicily", "FOO", "BAR")
      .exec();

    expect(results).toEqual([0, 545_518.87, null]);

    const keepErrorResults = await redis
      .pipeline()
      .geodist("Sicily", "Palermo", "Catania", "FT")
      .geodist("not-a-geo", "a", "b")
      .exec({ keepErrors: true });

    expect(keepErrorResults).toEqual([
      { error: undefined, result: 545_518.87 },
      {
        error: "WRONGTYPE Operation against a key holding the wrong kind of value",
        result: undefined,
      },
    ]);
  });

  test("preserves automaticDeserialization: false and custom deserialize", async () => {
    const client = respondWith("545518.8700");

    const raw = await new GeoDistCommand(["Sicily", "Palermo", "Catania", "FT"], {
      automaticDeserialization: false,
    }).exec(client);
    expect(raw as unknown).toBe("545518.8700");

    const doubled = await new GeoDistCommand(["Sicily", "Palermo", "Catania", "FT"], {
      deserialize: (result) => (result === null ? null : Number(result) * 2),
    }).exec(client);
    expect(doubled).toBe(1_091_037.74);
  });

  test("preserves static AbortSignal abort reasons", async () => {
    expect(
      (await abortedClient("Abort works!").geodist("Sicily", "Palermo", "Catania")) as unknown
    ).toBe("Abort works!");
    expect((await abortedClient("").geodist("Sicily", "Palermo", "Catania")) as unknown).toBe("");
    expect((await abortedClient("   ").geodist("Sicily", "Palermo", "Catania")) as unknown).toBe(
      "   "
    );
    expect((await abortedClient("00123").geodist("Sicily", "Palermo", "Catania")) as unknown).toBe(
      "00123"
    );
    expect((await abortedClient("0x10").geodist("Sicily", "Palermo", "Catania")) as unknown).toBe(
      "0x10"
    );
    expect(
      (await abortedClient("9007199254740993").geodist("Sicily", "Palermo", "Catania")) as unknown
    ).toBe("9007199254740993");
    expect(
      (await abortedClient("9007199254740993.0").geodist("Sicily", "Palermo", "Catania")) as unknown
    ).toBe("9007199254740993.0");
    expect(
      (await abortedClient({ a: 1 }).geodist("Sicily", "Palermo", "Catania")) as unknown
    ).toEqual({ a: 1 });
  });
});
