import { expect, test } from "bun:test";
import {
  BashInput,
  filePathOf,
  HookInput,
  PostToolUse,
  PostToolUseFailure,
  PreToolUse,
} from "./input";

test("an envelope with malformed fields still parses", () => {
  const input = PreToolUse.parse({ hook_event_name: "PreToolUse", session_id: 7, cwd: null });
  expect(input.session_id).toBe("");
  expect(input.cwd).toBe(process.cwd());
  expect(input.tool_input).toBeUndefined();
});

test("an envelope keeps fields the schema leaves unnamed", () => {
  const input = PreToolUse.parse({ hook_event_name: "PreToolUse", permission_mode: "plan" });
  expect(input.permission_mode).toBe("plan");
});

test.each([
  ["PreToolUse", PreToolUse],
  ["PostToolUse", PostToolUse],
  ["PostToolUseFailure", PostToolUseFailure],
] as const)("%s rejects another event's envelope", (_name, schema) => {
  expect(schema.safeParse({ hook_event_name: "Stop" }).success).toBe(false);
});

test("PostToolUseFailure defaults a missing error to empty", () => {
  expect(PostToolUseFailure.parse({ hook_event_name: "PostToolUseFailure" }).error).toBe("");
});

test.each<[string, unknown, string | undefined]>([
  ["a file tool input", { file_path: "/a.ts", content: "" }, "/a.ts"],
  ["an input for another tool", { command: "ls" }, undefined],
  ["a non-string path", { file_path: 3 }, undefined],
  ["a non-object input", "x", undefined],
])("filePathOf reads %s", (_name, toolInput, expected) => {
  expect(filePathOf(toolInput)).toBe(expected);
});

test("BashInput drops a non-string command", () => {
  expect(BashInput.parse({ command: 1 }).command).toBeUndefined();
});

test("HookInput reads an event without tool fields", () => {
  const input = HookInput.parse({ hook_event_name: "Stop", session_id: "s" });
  expect(input.tool_name).toBeUndefined();
  expect(input.hook_event_name).toBe("Stop");
});
