import type { CommandOptions } from "./command";
import { Command } from "./command";

/**
 * @see https://redis.io/commands/json.arrpop
 * @see node_modules/@upstash/redis/docs/commands/json/arrpop.mdx
 */
export class JsonArrPopCommand<TData> extends Command<(null | string)[], (TData | null)[]> {
  constructor(
    [key, path, index]: [key: string, path?: string, index?: number],
    opts?: CommandOptions<(null | string)[], (TData | null)[]>
  ) {
    const command: unknown[] = ["JSON.ARRPOP", key];
    if (index !== undefined) {
      // The index is positional, so it can't be sent without a path
      command.push(path ?? "$", index);
    } else if (path !== undefined) {
      command.push(path);
    }
    super(command, opts);
  }
}
