// The session's transcript, with the transcripts of the subagents it ran, so
// output a subagent printed counts as the session's own.

import { basename, dirname, join } from "node:path";

/** The transcript text, or null when there is no path or nothing can be read. */
export async function readTranscript(path: string | undefined): Promise<string | null> {
  if (path === undefined || path === "") {
    return null;
  }
  const main = await Bun.file(path)
    .text()
    .catch(() => null);
  if (main === null) {
    return null;
  }
  const dir = join(dirname(path), basename(path, ".jsonl"), "subagents");
  const parts = [main];
  try {
    for await (const file of new Bun.Glob("*.jsonl").scan({ cwd: dir, absolute: true })) {
      parts.push(
        await Bun.file(file)
          .text()
          .catch(() => ""),
      );
    }
  } catch {
    // No subagents directory: the main transcript is the whole record.
  }
  return parts.join("\n");
}
