// One record per validated PR body, in the mod-events log format, so the
// session index reads it into `mod_events` beside the mods' own events.

// oxlint-disable-next-line no-restricted-imports -- Bun has no append, and a read-then-write could drop a concurrent hook's line.
import { appendFile, mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import type { EvidenceWaiver, Provenance } from "./evidence";
import type { Waiver } from "./limits-verdict";
import type { Structure } from "./structure";
import type { JsonObject } from "../json.ts";

export interface Validation {
  sessionId: string;
  /** The PR command, as in `gh pr create`. */
  verb: string;
  rules: string[];
  structure: Structure;
  /** Why a body over the default structure limits passed them. */
  waiver: Waiver | null;
  /** Why a body with a flawed evidence section passed, when one was checked. */
  evidenceWaiver?: EvidenceWaiver | null;
  /** Whether fenced evidence was held to the transcript, or skipped for want of one. */
  evidenceProvenance?: Provenance | null;
}

export function eventsRoot(env: Record<string, string | undefined> = process.env): string {
  const config = env.CLAUDE_CONFIG_DIR;
  const base = config !== undefined && config !== "" ? config : join(homedir(), ".claude");
  return join(base, "mod-events");
}

export function validationRecord(event: Validation, at: Date): JsonObject {
  const ok = event.rules.length === 0;
  return {
    timestamp: at.toISOString(),
    severity_text: ok ? "INFO" : "WARN",
    severity_number: ok ? 9 : 13,
    event_name: "pull-request.body.validate",
    attributes: {
      verb: event.verb,
      rules: event.rules,
      ...event.structure,
      structure_waiver: event.waiver,
      evidence_waiver: event.evidenceWaiver ?? null,
      evidence_provenance: event.evidenceProvenance ?? null,
      "session.id": event.sessionId,
    },
    resource: { "service.name": "claude-code" },
    scope: { name: "pull-request" },
  };
}

export async function recordValidation(event: Validation, root: string): Promise<void> {
  if (!/^[\w-]+$/.test(event.sessionId)) {
    return;
  }
  const dir = join(root, event.sessionId);
  try {
    await mkdir(dir, { recursive: true });
    const line = JSON.stringify(validationRecord(event, new Date()));
    await appendFile(join(dir, "pull-request.validate.jsonl"), `${line}\n`);
  } catch (error) {
    console.error(`[pull-request/validate] validation event not recorded: ${String(error)}`);
  }
}
