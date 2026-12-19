---
"@upstash/redis": patch
---

Fix `bitpos` and the `json` commands `arrindex`, `arrpop`, `objkeys`, `objlen`, `resp`, `strlen` and `type` sending `null` when an optional argument is passed as `undefined`
