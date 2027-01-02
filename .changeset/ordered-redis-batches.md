---
"@upstash/redis": patch
---

Preserve submission order in automatic pipelines. Only retry known read operations after a network failure. Mixed pipelines and commands that can mutate data now reject on a lost response instead of replaying writes.
