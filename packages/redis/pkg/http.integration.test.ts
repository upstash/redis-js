import { afterAll, describe, expect, test } from "bun:test";
import { Redis } from "../platforms/nodejs";
import { LPushCommand } from "./commands/lpush";
import { SetCommand } from "./commands/set";
import { UpstashError } from "./error";
import { keygen, newHttpClient } from "./test-utils";

const client = newHttpClient();

const { newKey, cleanup } = keygen();
afterAll(cleanup);

const errorMessage = async (promise: Promise<unknown>) => {
  const error = await promise.then(
    () => null,
    (error_) => error_
  );
  expect(error).toBeInstanceOf(UpstashError);
  return (error as UpstashError).message;
};

describe("request error messages (integration)", () => {
  test("single command", async () => {
    const key = newKey();
    await new SetCommand([key, "text"]).exec(client);

    const message = await errorMessage(new LPushCommand([key, "my-value"]).exec(client));
    expect(message).toMatch(/^WRONGTYPE .*, command was: LPUSH$/s);
    expect(message).not.toContain(key);
    expect(message).not.toContain("my-value");
  });

  // The server refuses the whole request when the token is wrong
  test.each(["pipeline", "transaction"])("refused %s", async (type) => {
    const redis = new Redis({ url: client.baseUrl, token: "wrong-token" });
    const key = newKey();

    const batch = type === "pipeline" ? redis.pipeline() : redis.multi();
    const message = await errorMessage(batch.set(key, "my-value").get(key).exec());
    expect(message).toEndWith(`, ${type} of 2 commands: SET, GET`);
    // the error from the server is kept
    expect(message).not.toStartWith("undefined");
    expect(message).not.toContain(key);
    expect(message).not.toContain("my-value");
  });

  test("auto-pipelining with one failing command", async () => {
    const redis = Redis.fromEnv({ enableAutoPipelining: true });
    const [textKey, otherKey] = [newKey(), newKey()];
    await redis.set(textKey, "text");

    const [message, result] = await Promise.all([
      errorMessage(redis.lpush(textKey, "value-a")),
      redis.set(otherKey, "value-b"),
    ]);
    // one pipeline for the first set, one for the two commands above
    // @ts-expect-error pipelineCounter is not in type but accessible
    expect(redis.pipelineCounter).toBe(2);

    expect(result).toBe("OK");
    expect(message).toStartWith("Command failed: WRONGTYPE");
    for (const text of [textKey, otherKey, "value-a", "value-b"]) {
      expect(message).not.toContain(text);
    }
  });
});
