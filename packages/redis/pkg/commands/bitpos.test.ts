import { afterAll, describe, expect, test } from "bun:test";
import { keygen, newHttpClient } from "../test-utils";
import { BitPosCommand } from "./bitpos";
import { SetCommand } from "./set";

const client = newHttpClient();

const { newKey, cleanup } = keygen();
afterAll(cleanup);

describe("when key is not set", () => {
  test("returns 0", async () => {
    const key = newKey();
    const res = await new BitPosCommand([key, 0]).exec(client);
    expect(res).toEqual(0);
  });
});

describe("when key is set", () => {
  test("returns position of first set bit", async () => {
    const key = newKey();
    const value = "\u00FF\u00F0\u0000";
    await new SetCommand([key, value]).exec(client);
    const res = await new BitPosCommand([key, 0]).exec(client);
    expect(res).toEqual(2);
  });
});

describe("with start", () => {
  test("returns position of first set bit", async () => {
    const key = newKey();
    const value = "\u0000\u00FF\u00F0";
    await new SetCommand([key, value]).exec(client);
    const res = await new BitPosCommand([key, 0, 0]).exec(client);
    expect(res).toEqual(0);
  });
});

describe("with start and end", () => {
  test("returns position of first set bit", async () => {
    const key = newKey();
    const value = "\u0000\u00FF\u00F0";
    await new SetCommand([key, value]).exec(client);
    const res = await new BitPosCommand([key, 1, 2, -1]).exec(client);
    expect(res).toEqual(16);
  });
});

test("omits undefined optional arguments", () => {
  expect(new BitPosCommand(["key", 1, undefined, undefined]).command).toStrictEqual([
    "bitpos",
    "key",
    1,
  ]);
  expect(new BitPosCommand(["key", 1, 2, undefined]).command).toStrictEqual([
    "bitpos",
    "key",
    1,
    2,
  ]);
});

test("starts at 0 when only end is given", () => {
  expect(new BitPosCommand(["key", 1, undefined, 5]).command).toStrictEqual([
    "bitpos",
    "key",
    1,
    0,
    5,
  ]);
});
