import { decodeStdin } from "@bendrucker/claude-decode";
import type { z } from "zod";

/**
 * Read and validate a hook's stdin. A hook that throws on an unreadable payload
 * takes the tool call down with it, so a failure is reported on stderr and
 * returns null for the caller to exit on without output.
 */
export async function readInput<S extends z.ZodType>(
  schema: S,
  hook: string,
): Promise<z.output<S> | null> {
  try {
    return await decodeStdin(schema, `${hook} stdin`);
  } catch (error) {
    console.error(
      `[${hook}] Failed to parse hook input: ${error instanceof Error ? error.message : String(error)}`,
    );
    return null;
  }
}
