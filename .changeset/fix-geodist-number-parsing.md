---
"@upstash/redis": patch
---

Fix GEODIST returning trailing-zero distances such as `0.0000` or `545518.8700` as strings instead of numbers
