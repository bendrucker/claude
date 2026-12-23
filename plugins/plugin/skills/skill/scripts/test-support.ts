import type { HookInput } from "@bendrucker/claude-hooks";

export function makePostToolUseInput(overrides: Partial<HookInput> = {}): HookInput {
  return {
    session_id: "test",
    hook_event_name: "PostToolUse",
    tool_name: "Write",
    tool_input: { file_path: "/tmp/file", content: "" },
    ...overrides,
  };
}
