---
"@upstash/redis": minor
---

Commands now throw when their request is aborted with a plain `AbortSignal`. If you pass `signal: controller.signal`, catch the error (`error.name` is `"AbortError"`, or `"TimeoutError"` for `AbortSignal.timeout()`). When aborted with a custom reason, that reason is thrown.

Before, an aborted command could resolve with `null` or the abort reason as if it came from the database. A `signal` function, such as `signal: () => AbortSignal.timeout(1000)`, already threw and works as before.
