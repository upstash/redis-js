import { describe, expect, test } from "bun:test";

import { LmPopCommand } from "./lmpop";
import { RandomKeyCommand } from "./randomkey";
import { XReadCommand } from "./xread";
import { XReadGroupCommand } from "./xreadgroup";

// Key names that are also valid JSON. Redis gives them as strings, and the client must not parse them.
const NAMES = ["123", "null", "true", '"draft"', '{"a": 1}', "[1,2]"];

describe("key names that are valid JSON", () => {
  test("randomkey returns the key name unchanged", () => {
    const cmd = new RandomKeyCommand();
    for (const name of NAMES) {
      expect(cmd.deserialize(name)).toEqual(name);
    }
    expect(cmd.deserialize(null)).toBeNull();
  });

  test("lmpop returns the key name unchanged and deserializes the elements", () => {
    const cmd = new LmPopCommand<unknown>([1, ["123"], "LEFT"]);
    expect(cmd.deserialize(["123", ['{"a":1}', "2", "x"]])).toEqual(["123", [{ a: 1 }, 2, "x"]]);
    expect(cmd.deserialize(null)).toBeNull();
  });

  test("xread returns the stream names unchanged and deserializes the entries", () => {
    const cmd = new XReadCommand([
      ["123", '"draft"'],
      ["0-0", "0-0"],
    ]);
    expect(
      cmd.deserialize([
        ["123", [["1-0", ["field", '{"a":1}']]]],
        ['"draft"', [["2-0", ["n", "42"]]]],
      ] as unknown as number)
    ).toEqual([
      ["123", [["1-0", ["field", { a: 1 }]]]],
      ['"draft"', [["2-0", ["n", 42]]]],
    ]);
  });

  test("xreadgroup returns the stream names unchanged and deserializes the entries", () => {
    const cmd = new XReadGroupCommand(["group", "consumer", "123", ">"]);
    expect(
      cmd.deserialize([["123", [["1-0", ["field", '{"a":1}']]]]] as unknown as number)
    ).toEqual([["123", [["1-0", ["field", { a: 1 }]]]]]);
  });
});
