---
"@upstash/redis": patch
---

`randomkey()`, `lmpop()`, `xread()` and `xreadgroup()` return key and stream names as Redis gives them. Before, a name that is valid JSON was parsed: the key `"draft"` came back as `draft`, and the key `123` came back as the number `123`. Popped elements and stream entries are still deserialized.
