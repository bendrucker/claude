import type {
  PostToolUseFailureHookInput,
  PostToolUseHookInput,
  PreToolUseHookInput,
} from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";

// A hook that rejects its own stdin stops firing, so every envelope field falls
// back instead of failing the parse. The SDK types `cwd` as required, so a
// malformed input falls back to the hook process's own directory.
const tool = {
  session_id: z.string().catch(""),
  transcript_path: z.string().catch(""),
  cwd: z.string().catch(() => process.cwd()),
  tool_name: z.string().catch(""),
  tool_input: z.unknown().catch(undefined),
  tool_use_id: z.string().catch(""),
};

export const PreToolUse = z.looseObject({
  ...tool,
  hook_event_name: z.literal("PreToolUse"),
}) satisfies z.ZodType<PreToolUseHookInput>;

export const PostToolUse = z.looseObject({
  ...tool,
  hook_event_name: z.literal("PostToolUse"),
  tool_response: z.unknown().catch(undefined),
}) satisfies z.ZodType<PostToolUseHookInput>;

export const PostToolUseFailure = z.looseObject({
  ...tool,
  hook_event_name: z.literal("PostToolUseFailure"),
  error: z.string().catch(""),
}) satisfies z.ZodType<PostToolUseFailureHookInput>;

/**
 * The envelope of any event, for a hook that serves several or reads only the
 * shared fields. Only the tool events have tool fields.
 */
export const HookInput = z.looseObject({
  session_id: z.string().catch(""),
  hook_event_name: z.string().catch(""),
  transcript_path: z.string().optional().catch(undefined),
  tool_name: z.string().optional().catch(undefined),
  tool_input: z.unknown().optional(),
});
export type HookInput = z.infer<typeof HookInput>;

/** The Bash `tool_input` field hooks read. */
export const BashInput = z.looseObject({ command: z.string().optional().catch(undefined) });
export type BashInput = z.infer<typeof BashInput>;

/** The `tool_input` field the file tools (Read, Write, Edit) share. */
export const FileInput = z.looseObject({ file_path: z.string().optional().catch(undefined) });
export type FileInput = z.infer<typeof FileInput>;

export function filePathOf(toolInput: unknown): string | undefined {
  return FileInput.safeParse(toolInput).data?.file_path;
}
