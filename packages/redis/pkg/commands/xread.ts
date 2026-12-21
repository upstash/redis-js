import { deserializeStreamReadResponse } from "../util";
import type { CommandOptions } from "./command";
import { Command } from "./command";

export const UNBALANCED_XREAD_ERR =
  "ERR Unbalanced XREAD list of streams: for each stream key an ID or '$' must be specified";

type XReadCommandOptions = [
  key: string | string[],
  id: string | string[],
  options?: {
    count?: number;
    /**
     * @deprecated block is not yet supported in Upstash Redis
     */
    blockMS?: number;
  },
];

//This type ensures users have balanced stream keys and stream ids otherwise redis server will throw an error.
type XReadOptions = XReadCommandOptions extends [infer K, infer I, ...any[]]
  ? K extends string
    ? I extends string
      ? [
          key: string,
          id: string,
          options?: {
            count?: number;
            /**
             * @deprecated block is not yet supported in Upstash Redis
             */
            blockMS?: number;
          },
        ]
      : never
    : K extends string[]
      ? I extends string[]
        ? [
            key: string[],
            id: string[],
            options?: {
              count?: number;
              /**
               * @deprecated block is not yet supported in Upstash Redis
               */
              blockMS?: number;
            },
          ]
        : never
      : never
  : never;

/**
 * @see https://redis.io/commands/xread
 * @see node_modules/@upstash/redis/docs/commands/stream/xread.mdx
 */
export class XReadCommand extends Command<number, unknown[]> {
  constructor([key, id, options]: XReadOptions, opts?: CommandOptions<number, unknown[]>) {
    if (Array.isArray(key) && Array.isArray(id) && key.length !== id.length) {
      throw new Error(UNBALANCED_XREAD_ERR);
    }
    const commands: unknown[] = [];

    if (typeof options?.count === "number") {
      commands.push("COUNT", options.count);
    }
    if (typeof options?.blockMS === "number") {
      commands.push("BLOCK", options.blockMS);
    }

    commands.push(
      "STREAMS",
      ...(Array.isArray(key) ? [...key] : [key]),
      ...(Array.isArray(id) ? [...id] : [id])
    );

    super(["XREAD", ...commands], {
      // Stream names are key names, not JSON values. Only deserialize the entries.
      deserialize: deserializeStreamReadResponse,
      ...opts,
    });
  }
}
