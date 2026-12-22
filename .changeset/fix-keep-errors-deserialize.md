---
"@upstash/redis": patch
---

Fix `pipeline.exec({ keepErrors: true })` and auto-pipelining throwing a `TypeError` for the whole batch when a command with a custom deserializer (e.g. `hmget`, `hgetall`, `geopos`) fails
