# AI SDK telemetry → Upstash Redis Search

Capture Vercel AI SDK generations and tool calls as JSON in Upstash Redis, and
serve the analytics — latency percentiles, token stats, error counts — entirely
with **Redis Search aggregations**. Comes with a Next.js dashboard.

Add the integration to any AI SDK call:

```ts
import { generateText } from "ai";
import { openai } from "@ai-sdk/openai";
import { redisSearchTelemetry } from "./src/telemetry";

await generateText({
  model: openai("gpt-6-luna"),
  prompt,
  telemetry: {
    functionId: "weather-bot",
    integrations: [redisSearchTelemetry()], // one instance per call
  },
});
```

That's the whole write path. The integration buffers a generation's events and
flushes them in one pipeline at `onEnd`; every key written under the
`ai:event:` prefix is auto-indexed. Read it back with aggregations — Redis does
the math, no sorted sets:

```ts
import { telemetryIndex } from "./src/redis";

const index = telemetryIndex();
await index.waitIndexing(); // once per read request, never on the write path

// p50 / p95 / p99 latency per tool
await index.aggregate({
  filter: { type: { $eq: "toolCall" }, success: { $eq: true } },
  aggregations: {
    by_tool: {
      $terms: { field: "toolName", size: 20 },
      $aggs: {
        p: { $percentiles: { field: "durationMs", percents: [50, 95, 99] } },
      },
    },
  },
});
```

## Run

```bash
npm install
cp .env.example .env   # UPSTASH_REDIS_REST_URL/TOKEN + OPENAI_API_KEY
npm run dev            # dashboard at http://localhost:3000
```

The dashboard ensures the index exists on load (`createIndex` with
`existsOk: true`), lets you run an agent or seed sample data from the page, and
renders every chart from a single aggregation. CLI scripts: `npm run seed`
(emit real telemetry), `npm run analytics` (print the reads), `npm run test`
(acceptance checks). A 30-day TTL on each key gives a self-maintaining rolling
window.

## Error handling

- **Tool errors are recorded.** A throwing tool fires `onToolExecutionEnd` with a
  `tool-error` output, stored as `success: false`. The generation still finishes.
- **LLM-call errors are recorded.** If the model call fails, `onError` stores a
  generation with `finishReason: "error"` and zero tokens, and `generateText`
  still throws. Reproduce it by overriding `fetch` in `createOpenAI`
  ([cookbook](https://ai-sdk.dev/cookbook/node/intercept-fetch-requests)).
