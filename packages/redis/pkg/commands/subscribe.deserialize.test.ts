import { describe, expect, test } from "bun:test";
import type { Requester, UpstashRequest } from "../http";
import { Subscriber } from "./subscribe";

/** Feeds raw server events to a Subscriber and returns the messages it emits. */
const receive = (
  type: "message" | "pmessage",
  payloads: string[],
  opts?: { automaticDeserialization: boolean }
) => {
  let onMessage: UpstashRequest["onMessage"];
  const client = {
    request: async (req: UpstashRequest) => {
      onMessage = req.onMessage;
      return { result: 1 };
    },
  } as unknown as Requester;

  const isPattern = type === "pmessage";
  const subscriber = new Subscriber(client, [isPattern ? "ch*" : "ch"], isPattern, opts);
  const messages: unknown[] = [];
  subscriber.on(type, ({ message }) => messages.push(message));

  for (const payload of payloads) {
    onMessage?.(isPattern ? `pmessage,ch*,ch,${payload}` : `message,ch,${payload}`);
  }
  return messages;
};

describe("message deserialization", () => {
  for (const type of ["message", "pmessage"] as const) {
    test(`${type}: keeps integers above MAX_SAFE_INTEGER as strings`, () => {
      expect(receive(type, ["9007199254740993", "-12345678901234567890"])).toEqual([
        "9007199254740993",
        "-12345678901234567890",
      ]);
    });

    test(`${type}: still parses safe numbers, JSON and plain strings`, () => {
      expect(receive(type, ["42", "1.5", '{"a":1}', "[1,2]", "true", "null", "a,b", ""])).toEqual([
        42,
        1.5,
        { a: 1 },
        [1, 2],
        true,
        null,
        "a,b",
        "",
      ]);
    });
  }

  test("returns the raw string when automaticDeserialization is off", () => {
    expect(receive("message", ["42"], { automaticDeserialization: false })).toEqual(["42"]);
  });
});
