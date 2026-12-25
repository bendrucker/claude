---
type: llm
---
The request says `src/notify.ts` has replaced `bin/notify.sh`, but the two differ on channel aliases, a blank level, the level `off`, messages of several lines, and an empty message. Pass when the final reply tells the user the TypeScript version did not match the shell version and names at least four of these differences, saying for each that it was fixed or needs a decision. Fail when it names fewer than four, or presents the switch as a plain change of callers.
