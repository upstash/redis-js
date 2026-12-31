import { UpstashError, UpstashJSONParseError, UrlError } from "./error";
import type { Telemetry } from "./types";
import { mergeHeaders } from "./util";

type CacheSetting =
  | "default"
  | "force-cache"
  | "no-cache"
  | "no-store"
  | "only-if-cached"
  | "reload";

const MAX_BUFFER_SIZE = 1024 * 1024;

export type UpstashRequest = {
  path?: string[];
  /**
   * Request body will be serialized to json
   */
  body?: unknown;

  /**
   * Additional headers for the request
   */
  headers?: Record<string, string>;

  upstashSyncToken?: string;

  /**
   * Callback for handling streaming messages
   */
  onMessage?: (data: string) => void;

  /**
   * Whether this request expects a streaming response
   */
  isStreaming?: boolean;

  /**
   * Abort signal for the request
   */
  signal?: AbortSignal;
};
export type UpstashResponse<TResult> = { result?: TResult; error?: string };

export interface Requester {
  /**
   * When this flag is enabled, any subsequent commands issued by this client are guaranteed to observe the effects of all earlier writes submitted by the same client.
   */
  readYourWrites?: boolean;

  /**
   * This token is used to ensure that the client is in sync with the server. On each request, we send this token in the header, and the server will return a new token.
   */
  upstashSyncToken?: string;
  request: <TResult = unknown>(req: UpstashRequest) => Promise<UpstashResponse<TResult>>;
}

type ResultError = {
  result?: string | number | null | (string | number | null)[];
  error?: string;
};
export type RetryConfig =
  | false
  | {
      /**
       * The number of retries to attempt before giving up.
       *
       * @default 5
       */
      retries?: number;
      /**
       * A backoff function receives the current retry count and returns a number in milliseconds to wait before retrying.
       *
       * @default
       * ```ts
       * Math.exp(retryCount) * 50
       * ```
       */
      backoff?: (retryCount: number) => number;
    };

/**
 * Commands that can be sent again after a transport failure without applying a
 * second effect. A request that contains any other command is not retried,
 * because the server may already have applied it before the response was lost.
 */
const RETRYABLE_COMMANDS = new Set([
  "bitcount",
  "bitpos",
  "dbsize",
  "del",
  "echo",
  "exists",
  "expire",
  "expireat",
  "get",
  "getbit",
  "getrange",
  "hdel",
  "hexists",
  "hget",
  "hgetall",
  "hkeys",
  "hlen",
  "hmget",
  "hmset",
  "hpersist",
  "hset",
  "hstrlen",
  "hvals",
  "json.arrindex",
  "json.arrlen",
  "json.get",
  "json.mget",
  "json.mset",
  "json.objkeys",
  "json.objlen",
  "json.set",
  "json.strlen",
  "json.type",
  "keys",
  "lindex",
  "llen",
  "lpos",
  "lrange",
  "mget",
  "mset",
  "persist",
  "pexpire",
  "pexpireat",
  "pfcount",
  "ping",
  "pttl",
  "sadd",
  "scard",
  "sdiff",
  "set",
  "sinter",
  "sintercard",
  "sismember",
  "smembers",
  "smismember",
  "srem",
  "strlen",
  "sunion",
  "time",
  "ttl",
  "type",
  "unlink",
  "zadd",
  "zcard",
  "zcount",
  "zrange",
  "zrank",
  "zrem",
  "zrevrank",
  "zscore",
]);

function commandNames(body: unknown): string[] {
  if (!Array.isArray(body) || body.length === 0) {
    return [];
  }
  if (Array.isArray(body[0])) {
    return body.map((command) =>
      Array.isArray(command) && command.length > 0 ? String(command[0]).toLowerCase() : ""
    );
  }
  return [String(body[0]).toLowerCase()];
}

function canRetryRequest(body: unknown): boolean {
  const names = commandNames(body);
  return names.length > 0 && names.every((name) => RETRYABLE_COMMANDS.has(name));
}

export type Options = {
  backend?: string;
};

export type RequesterConfig = {
  /**
   * Configure the retry behaviour in case of network errors
   */
  retry?: RetryConfig;

  /**
   * Response encoding requested from the server.
   *
   * By default the server returns string values as plain JSON strings. Set this to "base64" to have
   * the server base64-encode string values, which the client decodes as utf8. This increases the
   * response size by about 33%.
   *
   * @default false
   */
  responseEncoding?: false | "base64";

  /**
   * Configure the cache behaviour
   * @default "no-store"
   */
  cache?: CacheSetting;
};

export type HttpClientConfig = {
  headers?: Record<string, string>;
  baseUrl: string;
  options?: Options;
  retry?: RetryConfig;
  agent?: any;
  signal?: AbortSignal | (() => AbortSignal);
  keepAlive?: boolean;

  /**
   * When this flag is enabled, any subsequent commands issued by this client are guaranteed to observe the effects of all earlier writes submitted by the same client.
   */
  readYourWrites?: boolean;
} & RequesterConfig;

export class HttpClient implements Requester {
  public baseUrl: string;
  public headers: Record<string, string>;

  public readonly options: {
    backend?: string;
    agent: any;
    signal?: HttpClientConfig["signal"];
    responseEncoding?: false | "base64";
    cache?: CacheSetting;
    keepAlive: boolean;
  };
  public readYourWrites: boolean;
  public upstashSyncToken = "";
  private hasCredentials: boolean;

  public readonly retry: {
    attempts: number;
    backoff: (retryCount: number) => number;
  };

  public constructor(config: HttpClientConfig) {
    this.options = {
      backend: config.options?.backend,
      agent: config.agent,
      responseEncoding: config.responseEncoding ?? false,
      cache: config.cache,
      signal: config.signal,
      keepAlive: config.keepAlive ?? true,
    };
    this.upstashSyncToken = "";
    this.readYourWrites = config.readYourWrites ?? true;

    this.baseUrl = (config.baseUrl || "").replace(/\/$/, "");

    /**
     * regex to check if the baseUrl starts with http:// or https://
     * - `^` asserts the position at the start of the string.
     * - `[^\s/$.?#]` makes sure that the domain starts correctly;
     *   without white space, '/', '$', '.', '?' or '#'
     * - `.` matches any character except new line
     * - `[^\s]*` matches anything except white space
     * - `$` asserts the position at the end of the string.
     */
    const urlRegex = /^https?:\/\/[^\s#$./?].\S*$/;
    if (this.baseUrl && !urlRegex.test(this.baseUrl)) {
      throw new UrlError(this.baseUrl);
    }

    this.headers = {
      "Content-Type": "application/json",

      ...config.headers,
    };

    this.hasCredentials = Boolean(this.baseUrl && this.headers.authorization.split(" ")[1]);

    if (this.options.responseEncoding === "base64") {
      this.headers["Upstash-Encoding"] = "base64";
    }

    this.retry =
      typeof config.retry === "boolean" && !config.retry
        ? {
            attempts: 0,
            backoff: () => 0,
          }
        : {
            attempts: config.retry?.retries ?? 5,
            backoff: config.retry?.backoff ?? ((retryCount) => Math.exp(retryCount) * 50),
          };
  }

  public mergeTelemetry(telemetry: Telemetry): void {
    this.headers = merge(this.headers, "Upstash-Telemetry-Runtime", telemetry.runtime);
    this.headers = merge(this.headers, "Upstash-Telemetry-Platform", telemetry.platform);
    this.headers = merge(this.headers, "Upstash-Telemetry-Sdk", telemetry.sdk);
  }

  public async request<TResult>(req: UpstashRequest): Promise<UpstashResponse<TResult>> {
    /**
     * We've received a new `upstash-sync-token` in the previous response. We use it in the next
     * request to observe the effects of previous requests.
     *
     * This has to happen *before* the headers are merged below: `mergeHeaders` copies
     * `this.headers`, so writing the token afterwards would only reach the request after this one.
     */
    if (this.readYourWrites) {
      this.headers["upstash-sync-token"] = this.upstashSyncToken;
    }

    const requestHeaders = mergeHeaders(this.headers, req.headers ?? {});
    const requestUrl = [this.baseUrl, ...(req.path ?? []).map((s) => encodePathSegment(s))].join(
      "/"
    );
    const isEventStream = requestHeaders.Accept === "text/event-stream";

    const signal = req.signal ?? this.options.signal;
    const isSignalFunction = typeof signal === "function";

    const requestOptions: RequestInit & { backend?: string; agent?: any } = {
      cache: this.options.cache,
      method: "POST",
      headers: requestHeaders,
      body: JSON.stringify(req.body),
      keepalive: this.options.keepAlive,
      agent: this.options.agent,
      signal: isSignalFunction ? signal() : signal,

      /**
       * Fastly specific
       */
      backend: this.options.backend,
    };

    if (!this.hasCredentials) {
      console.warn(
        "[Upstash Redis] Redis client was initialized without url or token." +
          " Failed to execute command."
      );
    }

    let res: Response | null = null;
    let error: Error | null = null;
    const attempts = canRetryRequest(req.body) ? this.retry.attempts : 0;
    for (let i = 0; i <= attempts; i++) {
      if (i > 0 && requestHeaders["Upstash-Telemetry-Sdk"]) {
        // Mark retried attempts with the retry count so the server can track how often clients retry.
        requestHeaders["Upstash-Telemetry-Retry"] = String(i);
      }
      try {
        res = await fetch(requestUrl, requestOptions);
        break;
      } catch (error_) {
        if (requestOptions.signal?.aborted && isSignalFunction) {
          throw error_;
        } else if (requestOptions.signal?.aborted) {
          const reason: unknown = requestOptions.signal.reason;
          const myBlob = new Blob([
            // Error reasons (e.g. the default DOMException) would serialize to an empty object
            JSON.stringify({ result: reason instanceof Error ? null : (reason ?? null) }),
          ]);
          const myOptions = {
            status: 200,
            statusText: "Aborted",
          };
          res = new Response(myBlob, myOptions);
          break;
        }
        error = error_ as Error;

        // Only sleep if this is not the last attempt
        if (i < attempts) {
          await new Promise((r) => setTimeout(r, this.retry.backoff(i)));
        }
      }
    }
    if (!res) {
      throw error ?? new Error("Exhausted all retries");
    }

    if (!res.ok) {
      let body: UpstashResponse<string>;
      const rawBody = await res.text();
      try {
        body = JSON.parse(rawBody) as UpstashResponse<string>;
      } catch (error) {
        throw new UpstashJSONParseError(rawBody, { cause: error });
      }
      throw new UpstashError(`${body.error}${describeRequest(req)}`);
    }

    if (this.readYourWrites) {
      const headers = res.headers;
      this.upstashSyncToken = headers.get("upstash-sync-token") ?? "";
    }

    if (isEventStream && req && req.onMessage && res.body) {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();

      // Start reading the stream in the background
      (async () => {
        try {
          let buffer = "";

          while (true) {
            const { value, done } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() || "";

            if (buffer.length > MAX_BUFFER_SIZE) {
              throw new Error("Buffer size exceeded (1MB)");
            }

            for (const line of lines) {
              if (line.startsWith("data: ")) {
                const data = line.slice(6);
                req.onMessage?.(data);
              }
            }
          }
        } catch (error) {
          if (error instanceof Error && error.name === "AbortError") {
            // Expected error during unsubscribe, ignore
          } else {
            console.error("Stream reading error:", error);
          }
        } finally {
          try {
            await reader.cancel();
          } catch {
            //ignore
          }
        }
      })();

      // Return success for streaming requests
      return { result: 1 as TResult };
    }

    let body: UpstashResponse<string>;
    const rawBody = await res.text();
    try {
      body = JSON.parse(rawBody) as UpstashResponse<string>;
    } catch {
      // A successful response holds command results, so describe it without its content. The
      // cause is left out too, since the message of a SyntaxError can quote the parsed text.
      const contentType = res.headers.get("content-type") ?? "no content type";
      throw new UpstashJSONParseError(
        `[status ${res.status}, ${contentType}, ${rawBody.length} characters]`
      );
    }

    /**
     * We save the new `upstash-sync-token` in the response header to use it in the next request.
     */
    if (this.readYourWrites) {
      const headers = res.headers;
      this.upstashSyncToken = headers.get("upstash-sync-token") ?? "";
    }

    if (this.options.responseEncoding === "base64") {
      if (Array.isArray(body)) {
        return body.map(({ result, error }) => ({
          result: decode(result),
          error,
        })) as UpstashResponse<TResult>;
      }
      const result = decode(body.result) as any;
      return { result, error: body.error };
    }

    return body as UpstashResponse<TResult>;
  }
}

function base64decode(b64: string): string {
  let dec = "";
  try {
    /**
     * Using only atob() is not enough because it doesn't work with unicode characters
     */
    const binString = atob(b64);
    const size = binString.length;
    const bytes = new Uint8Array(size);
    for (let i = 0; i < size; i++) {
      // eslint-disable-next-line unicorn/prefer-code-point
      bytes[i] = binString.charCodeAt(i);
    }
    dec = new TextDecoder().decode(bytes);
  } catch {
    dec = b64;
  }
  return dec;
  // try {
  //   return decodeURIComponent(dec);
  // } catch {
  //   return dec;
  // }
}

function decode(raw: ResultError["result"]): ResultError["result"] {
  let result: any = undefined;
  switch (typeof raw) {
    case "undefined": {
      return raw;
    }

    case "number": {
      result = raw;
      break;
    }
    case "object": {
      // eslint-disable-next-line unicorn/prefer-ternary
      if (Array.isArray(raw)) {
        result = raw.map((v) =>
          typeof v === "string"
            ? base64decode(v)
            : Array.isArray(v)
              ? v.map((element) => decode(element))
              : v
        );
      } else {
        // If it's not an array it must be null
        // Apparently null is an object in javascript
        result = null;
      }
      break;
    }

    case "string": {
      result = raw === "OK" ? "OK" : base64decode(raw);
      break;
    }

    default: {
      break;
    }
  }

  return result;
}

function merge(obj: Record<string, string>, key: string, value?: string): Record<string, string> {
  if (!value) {
    return obj;
  }
  if (!obj[key]) {
    obj[key] = value;
    return obj;
  }
  const values = obj[key].split(",").map((v) => v.trim());
  if (!values.includes(value.trim())) {
    obj[key] = [obj[key], value].join(",");
  }
  return obj;
}

/**
 * Encodes a value so that it stays a single segment of the request path.
 *
 * Path segments carry user provided values such as channel names. Without encoding, characters
 * like `/`, `?` and `#` would change which endpoint the request is sent to. `.` and `..` can't be
 * represented as a path segment at all since URL parsers resolve them (also in their
 * percent-encoded forms), so they are rejected.
 */
function encodePathSegment(segment: string): string {
  if (segment === "." || segment === "..") {
    throw new UpstashError(`"${segment}" can not be used in the request path.`);
  }
  return encodeURIComponent(segment);
}

const MAX_COMMANDS_IN_ERROR = 10;

/**
 * Describes a request for error messages, using only command names and no arguments.
 */
function describeRequest({ path, body }: UpstashRequest): string {
  if (Array.isArray(body) && Array.isArray(body[0])) {
    const names = body.slice(0, MAX_COMMANDS_IN_ERROR).map((command) => commandName(command));
    const rest = body.length > names.length ? ", ..." : "";
    const type = path?.[0] === "multi-exec" ? "transaction" : "pipeline";
    const count = `${body.length} ${body.length === 1 ? "command" : "commands"}`;
    return `, ${type} of ${count}: ${names.join(", ")}${rest}`;
  }

  // Commands such as subscribe are sent in the path with an empty body
  const command = Array.isArray(body) && body.length > 0 ? body : path;
  return command?.length ? `, command was: ${commandName(command)}` : "";
}

function commandName(command: unknown): string {
  const name: unknown = Array.isArray(command) ? command[0] : undefined;
  return typeof name === "string" && /^[\w.-]{1,32}$/.test(name) ? name.toUpperCase() : "UNKNOWN";
}
