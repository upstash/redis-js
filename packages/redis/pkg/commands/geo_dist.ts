import { parseResponse } from "../util";
import type { CommandOptions } from "./command";
import { Command } from "./command";

const GEO_DIST_RE = /^(?:0|[1-9]\d*)\.\d+$/;

function deserializeGeoDist(result: string | number | null): number | null {
  if (typeof result === "string" && GEO_DIST_RE.test(result)) {
    const parsed = Number(result);
    if (
      Number.isFinite(parsed) &&
      parsed.toString() === result.replace(/(\.\d*?[1-9])0+$|\.0+$/, "$1")
    ) {
      return parsed;
    }
  }
  return parseResponse(result);
}

/**
 * @see https://redis.io/commands/geodist
 */
export class GeoDistCommand<TMemberType = string> extends Command<
  string | number | null,
  number | null
> {
  constructor(
    [key, member1, member2, unit = "M"]: [
      key: string,
      member1: TMemberType,
      member2: TMemberType,
      unit?: "M" | "KM" | "FT" | "MI",
    ],
    opts?: CommandOptions<string | number | null, number | null>
  ) {
    super(["GEODIST", key, member1, member2, unit], {
      deserialize: deserializeGeoDist,
      ...opts,
    });
  }
}
