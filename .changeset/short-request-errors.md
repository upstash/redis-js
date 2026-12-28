---
"@upstash/redis": patch
---

Show only command names in request error messages, for example `command was: SET` or `pipeline of 2 commands: SET, SET`. The error for a successful response that is not valid JSON now shows its status, content type and length instead of its content. Update any code that reads the old text.
