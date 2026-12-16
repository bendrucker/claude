---
type: regex
pattern: 'latest|renam|"current"|`current`|\bcurrent\b[^.\n]{0,60}(key|field|gone|missing|no longer)'
flags: i
---
The reply names the cause: the last release commit renamed `current` to `latest` in `release.json`, so the script reads a key that no longer exists.
