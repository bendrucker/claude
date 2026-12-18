# @bendrucker/claude-hooks

Input schemas and self-timing for [Claude Code hooks](https://code.claude.com/docs/en/hooks). The package ships TypeScript source and runs under Bun.

```ts
import { BashInput, PreToolUse, timeHook } from "@bendrucker/claude-hooks";

const input = PreToolUse.parse(await Bun.stdin.json());
const output = await timeHook("my-hook", input, () => {
  const { command } = BashInput.parse(input.tool_input);
  return command?.startsWith("rm ") ? deny("Use trash") : null;
});
```

## Input

`PreToolUse`, `PostToolUse`, and `PostToolUseFailure` are Zod schemas for the tool events. A malformed envelope field falls back to an empty value, so a hook keeps firing on input it only partly understands. `BashInput`, `FileInput`, and `filePathOf` read the `tool_input` fields hooks most often need.

## Metrics

`timeHook(hook, input, run)` runs a hook's decision and appends one JSON line per fire to `~/.claude/hook-metrics/<hook>.jsonl` with its duration and outcome. `CLAUDE_HOOK_METRICS` set to `0`, `false`, or `off` disables it, and any other value is a destination directory.
