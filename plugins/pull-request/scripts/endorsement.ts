// PR bodies Ben approved in a `review:human` review. Plannotator or Rex submits
// the approval as a prompt, which the model cannot do, and the digest is stored
// in the plugin data dir, which sandboxed Bash cannot write. A body counts as
// endorsed only while its text matches what was approved.

// oxlint-disable-next-line no-restricted-imports -- Bun has no append, and a read-then-write could drop a concurrent hook's line.
import { appendFile, mkdir } from "node:fs/promises";
import { basename, isAbsolute, join } from "node:path";

export const DRAFT_NAME = /^pr-body.*\.md$/;

export function endorsementsDir(
  env: Record<string, string | undefined> = process.env,
): string | null {
  const data = env.CLAUDE_PLUGIN_DATA;
  return data === undefined || data === "" ? null : join(data, "endorsed");
}

function digest(body: string): string {
  return new Bun.CryptoHasher("sha256").update(body.trim()).digest("hex");
}

export async function endorse(body: string, dir: string): Promise<void> {
  await mkdir(dir, { recursive: true });
  await Bun.write(join(dir, digest(body)), "");
}

export async function isEndorsed(body: string, dir: string | null): Promise<boolean> {
  return dir !== null && (await Bun.file(join(dir, digest(body))).exists());
}

export type ApprovalSource = "plannotator" | "review";

export interface Approval {
  source: ApprovalSource;
  files: string[];
}

// The plannotator plugin's approval names the approved file on a `Target:`
// line. The header must be in the first three lines, under at most the harness
// framing, so a quoted approval deeper in a prompt does not count.
const PLANNOTATOR_APPROVED = /^Plannotator: .+ — Approved\.\nTarget: (.+)$/m;

// Rex's review surface opens its prompt with the outcome tag.
const REVIEW_APPROVED = "[review: approved]";

async function draftsIn(cwd: string): Promise<string[]> {
  const glob = new Bun.Glob("tmp/pr-body*.md");
  const files = await Array.fromAsync(glob.scan({ cwd, absolute: true, onlyFiles: true }));
  return files.toSorted();
}

/** The PR body drafts a prompt approves, or null for any other prompt. */
export async function approvedDrafts(prompt: string, cwd: string): Promise<Approval | null> {
  const head = prompt.split("\n").slice(0, 3).join("\n");
  const target = PLANNOTATOR_APPROVED.exec(head)?.[1]?.trim();
  if (target !== undefined) {
    const file = isAbsolute(target) ? target : join(cwd, target);
    return DRAFT_NAME.test(basename(file)) ? { source: "plannotator", files: [file] } : null;
  }
  if (!prompt.trimStart().startsWith(REVIEW_APPROVED)) return null;
  const files = await draftsIn(cwd);
  return files.length > 0 ? { source: "review", files } : null;
}

export interface EndorsementEvent {
  sessionId: string;
  source: ApprovalSource;
  files: number;
}

export async function recordEndorsement(event: EndorsementEvent, root: string): Promise<void> {
  if (!/^[\w-]+$/.test(event.sessionId)) return;
  const dir = join(root, event.sessionId);
  const record = {
    timestamp: new Date().toISOString(),
    severity_text: "INFO",
    severity_number: 9,
    event_name: "pull-request.body.endorse",
    attributes: { source: event.source, files: event.files, "session.id": event.sessionId },
    resource: { "service.name": "claude-code" },
    scope: { name: "pull-request" },
  };
  try {
    await mkdir(dir, { recursive: true });
    await appendFile(join(dir, "pull-request.endorse.jsonl"), `${JSON.stringify(record)}\n`);
  } catch (error) {
    console.error(`[pull-request/endorse] endorsement event not recorded: ${String(error)}`);
  }
}
