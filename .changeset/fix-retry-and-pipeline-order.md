---
"@upstash/redis": patch
---

Stop retrying commands that are not safe to apply twice, and make auto-pipelined reads wait for writes from the same batch
