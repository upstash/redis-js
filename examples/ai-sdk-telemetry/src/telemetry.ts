import type { Telemetry } from "ai";
import { redis, EVENT_PREFIX, TTL_SECONDS } from "./redis";

type TelemetryDoc = {
  type: "generation" | "toolCall";
  functionId?: string;
  model?: string;
  toolName?: string;
  finishReason?: string;
  success?: boolean;
  durationMs?: number;
  totalTokens?: number;
  inputTokens?: number;
  outputTokens?: number;
  ts: string;
};

// @upstash/redis is HTTP-based: each json.set + expire is two round trips.
// On a hot streaming path we don't want to pay that per hook, so we buffer
// every event produced during one generation and flush them all in a single
// pipeline when it ends. Create one instance per call, so each generation owns
// its own buffer.
export function redisSearchTelemetry(): Telemetry {
  let buffer: TelemetryDoc[] = [];
  let functionId = "unknown";
  let model = "unknown";

  // One round trip for the whole generation (all tool calls + the generation
  // doc). No waitIndexing() here: indexing is batched and waiting would add
  // latency to every generation. Wait once on the read path instead.
  async function flush() {
    const pipeline = redis.pipeline();
    for (const doc of buffer) {
      const key = `${EVENT_PREFIX}${crypto.randomUUID()}`;
      pipeline.json.set(key, "$", doc);
      pipeline.expire(key, TTL_SECONDS);
    }
    buffer = [];
    await pipeline.exec();
  }

  return {
    onStart(event) {
      functionId = event.functionId ?? functionId;
      model = event.modelId ?? model;
    },

    onToolExecutionEnd(event) {
      buffer.push({
        type: "toolCall",
        toolName: event.toolCall.toolName,
        functionId,
        model,
        success: event.toolOutput.type === "tool-result",
        durationMs: event.toolExecutionMs,
        ts: new Date().toISOString(),
      });
    },

    async onEnd(event) {
      // onEnd also fires for embeddings and other operations
      if (!("finishReason" in event)) return;

      buffer.push({
        type: "generation",
        functionId,
        model,
        finishReason: event.finishReason,
        totalTokens: event.usage.totalTokens ?? 0,
        inputTokens: event.usage.inputTokens ?? 0,
        outputTokens: event.usage.outputTokens ?? 0,
        ts: new Date().toISOString(),
      });
      await flush();
    },

    // The model call failed, so there is no usage to record
    async onError() {
      buffer.push({
        type: "generation",
        functionId,
        model,
        finishReason: "error",
        totalTokens: 0,
        inputTokens: 0,
        outputTokens: 0,
        ts: new Date().toISOString(),
      });
      await flush();
    },
  };
}
