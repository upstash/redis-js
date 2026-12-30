---
"@upstash/redis": patch
---

Keep integers above `Number.MAX_SAFE_INTEGER` as strings in `subscribe` and `psubscribe` messages, like `get` does, instead of rounding them.
