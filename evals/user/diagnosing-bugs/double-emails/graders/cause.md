---
type: regex
pattern: '(timeout|timed out)[^\n]{0,200}(still|keeps?|continu|complet|finish|in flight|in-flight|not cancel|doesn.t cancel|does not cancel|never cancel|abort)|(still|keeps?|continu|complet|finish|in flight|in-flight|not cancel|doesn.t cancel|does not cancel|never cancel|abort)[^\n]{0,200}(timeout|timed out)'
flags: i
---
The reply names the cause: the timeout rejects the race but leaves the original send running, which completes late while the retry sends again.
