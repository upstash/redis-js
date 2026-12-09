import { expect, test } from "bun:test";
import type { Requester, UpstashRequest } from "../http";
import { HKeysCommand } from "./hkeys";
import { HScanCommand } from "./hscan";

function reply(result: unknown, expectedCommand: (string | number)[]): Requester {
  return {
    request: async <TResult>({ body }: UpstashRequest) => {
      expect(body).toEqual(expectedCommand);
      return { result: result as TResult };
    },
  };
}

test("HKEYS preserves field names that look like JSON values", async () => {
  const fields = ["123", "null", '"draft"', '{"a": 1}', "name"];

  expect(await new HKeysCommand(["hash"]).exec(reply(fields, ["hkeys", "hash"]))).toEqual(fields);
});

test("HSCAN preserves field names and the cursor while deserializing values", async () => {
  const response: [string, string[]] = [
    "9007199254740993",
    ["123", "42", "null", '{"ok":true}', '"draft"', '"value"', "name", "plain"],
  ];

  expect(await new HScanCommand(["hash", 0]).exec(reply(response, ["hscan", "hash", 0]))).toEqual([
    "9007199254740993",
    ["123", 42, "null", { ok: true }, '"draft"', "value", "name", "plain"],
  ]);
});

test("HSCAN leaves values untouched when automatic deserialization is disabled", async () => {
  const response: [string, string[]] = ["0", ["123", "42", "null", "true"]];

  expect(
    await new HScanCommand(["hash", 0], { automaticDeserialization: false }).exec(
      reply(response, ["hscan", "hash", 0])
    )
  ).toEqual(response);
});
