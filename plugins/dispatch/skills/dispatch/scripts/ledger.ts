// concurrent dispatches append to one ledger, so writes need O_APPEND atomicity. Bun.write read-modify-write would drop lines.
// oxlint-disable-next-line no-restricted-imports
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { AGENTS } from "./agents";

// One line per dispatch, written as soon as the worktree exists, so a later
// session can see what was handed out and to which session. A dispatch that
// failed after that point leaves a checkout nobody owns, which is the case
// cleanup most needs, so `orphaned` rows carry the path with a null target.
const DispatchRowSchema = z.object({
  ts: z.string(),
  // Absent from rows written before dispatch took other agents, which were all claude.
  agent: z.enum(AGENTS).optional(),
  key: z.string().optional(),
  task: z.string(),
  // The tracker item the work board links this session to.
  taskUrl: z.string().optional(),
  repo: z.string(),
  branch: z.string(),
  path: z.string().nullable(),
  mux: z.enum(["rex", "bg"]),
  target: z.string().nullable(),
  host: z.string().nullable(),
  name: z.string(),
  // Absent from rows written before dispatch recorded them.
  title: z.string().optional(),
  place: z.enum(["pane", "tab", "bg"]).optional(),
  session: z.string().nullable(),
  // The name the dispatched session reaches its dispatcher by.
  sender: z.string().nullable(),
  // `failed` is a dispatch that reused a worktree it did not create.
  outcome: z.enum(["dispatched", "orphaned", "failed"]),
});

export type DispatchLedgerRow = z.infer<typeof DispatchRowSchema>;

// One line per pane close or per finished background watch, so cleanup can
// find the work a closed session left on disk. `outcome` is set on `ended` rows.
const ClosedRowSchema = z.object({
  event: z.enum(["closed", "parked", "ended"]),
  ts: z.string(),
  session: z.string(),
  fork: z.string().nullable(),
  branch: z.string().nullable(),
  path: z.string().nullable(),
  head: z.string().nullable(),
  dirty: z.number().nullable(),
  ahead: z.number().nullable(),
  pr: z.string().nullable(),
  mux: z.literal("rex").nullable(),
  target: z.string().nullable(),
  summary: z.string().nullable(),
  outcome: z.enum(["merged", "closed", "stopped"]).optional(),
});

export type ClosedRow = z.infer<typeof ClosedRowSchema>;

export type LedgerRow = DispatchLedgerRow | ClosedRow;

type Env = Readonly<Record<string, string | undefined>>;

function nonEmpty(value: string | undefined): string | undefined {
  return value == null || value === "" ? undefined : value;
}

export function resolveStateDir(override?: string, env: Env = process.env): string {
  const dir = nonEmpty(override);
  if (dir != null) {
    return dir;
  }
  const home = nonEmpty(env.HOME) ?? homedir();
  const state = join(
    nonEmpty(env.XDG_STATE_HOME) ?? join(home, ".local", "state"),
    "dispatch-agent",
  );
  adoptPluginLedger(home, state);
  return state;
}

// Remove once no machine still holds the ledger under the plugin data dir,
// where it lived before it moved to the XDG state dir.
function adoptPluginLedger(home: string, state: string): void {
  const legacy = join(
    home,
    ".claude",
    "plugins",
    "data",
    "dispatch-bendrucker",
    "dispatches.jsonl",
  );
  const target = ledgerPath(state);
  if (!existsSync(legacy) || existsSync(target)) {
    return;
  }
  mkdirSync(state, { recursive: true });
  renameSync(legacy, target);
}

export function ledgerPath(stateDir: string): string {
  return join(stateDir, "dispatches.jsonl");
}

export function appendDispatch(row: LedgerRow, stateDir: string): void {
  mkdirSync(stateDir, { recursive: true });
  appendFileSync(ledgerPath(stateDir), `${JSON.stringify(row)}\n`);
}

export function parseLedgerLine(line: string): LedgerRow | null {
  let json: unknown;
  try {
    json = JSON.parse(line);
  } catch {
    // A torn or foreign line is skipped so the rest of the ledger still reads.
    return null;
  }
  const schema =
    typeof json === "object" && json !== null && "event" in json
      ? ClosedRowSchema
      : DispatchRowSchema;
  const parsed = schema.safeParse(json);
  return parsed.success ? parsed.data : null;
}

export function readLedger(stateDir: string): LedgerRow[] {
  const file = ledgerPath(stateDir);
  if (!existsSync(file)) {
    return [];
  }
  return readFileSync(file, "utf8")
    .split("\n")
    .filter((line) => line.trim() !== "")
    .flatMap((line) => parseLedgerLine(line) ?? []);
}

export function isClosedRow(row: LedgerRow): row is ClosedRow {
  return "event" in row;
}
