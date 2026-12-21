import type { CommandOptions } from "./command";
import { Command } from "./command";

/**
 * @see https://redis.io/commands/json.arrindex
 * @see node_modules/@upstash/redis/docs/commands/json/arrindex.mdx
 */
export class JsonArrIndexCommand<TValue> extends Command<(null | string)[], (null | number)[]> {
  constructor(
    [key, path, value, start, stop]: [
      key: string,
      path: string,
      value: TValue,
      start?: number,
      stop?: number,
    ],
    opts?: CommandOptions<(null | string)[], (null | number)[]>
  ) {
    const command: unknown[] = ["JSON.ARRINDEX", key, path, value];
    if (stop !== undefined) {
      // The stop index is positional, so it can't be sent without a start index
      command.push(start ?? 0, stop);
    } else if (start !== undefined) {
      command.push(start);
    }
    super(command, opts);
  }
}
