import { isClosedRow, readLedger } from "../../dispatch/scripts/ledger";
import type { ClosedRow } from "../../dispatch/scripts/ledger";
import type { GitFacts } from "./git";
import type { Pane } from "./muxer";

export type Outcome = NonNullable<ClosedRow["outcome"]>;

interface RowFields {
  ts: string;
  session: string;
  fork: string | null;
  pr: string | null;
  summary: string | null;
}

function base(facts: GitFacts, fields: RowFields) {
  return {
    ...fields,
    branch: facts.branch,
    path: facts.toplevel,
    head: facts.head,
    dirty: facts.dirty,
    ahead: facts.ahead,
  };
}

export function closedRow(facts: GitFacts, fields: RowFields, pane: Pane): ClosedRow {
  return { event: "closed", ...base(facts, fields), mux: pane.mux, target: pane.target };
}

export function parkedRow(facts: GitFacts, fields: RowFields, pane: Pane): ClosedRow {
  return { event: "parked", ...base(facts, fields), mux: pane.mux, target: pane.target };
}

export function endedRow(facts: GitFacts, fields: RowFields, outcome: Outcome): ClosedRow {
  return { event: "ended", ...base(facts, fields), mux: null, target: null, outcome };
}

// A parked session is still running and owns its work.
export function leftBehind(rows: readonly ClosedRow[]): ClosedRow[] {
  const latest = new Map<string, ClosedRow>();
  for (const row of rows) {
    if (row.event === "parked") {
      continue;
    }
    const key = row.path ?? row.branch ?? row.ts;
    latest.delete(key);
    latest.set(key, row);
  }
  return [...latest.values()].filter((row) => (row.dirty ?? 0) > 0 || (row.ahead ?? 0) > 0);
}

export function closedRows(stateDir: string, onlyLeftBehind: boolean): ClosedRow[] {
  const rows = readLedger(stateDir).filter(isClosedRow);
  return onlyLeftBehind ? leftBehind(rows) : rows;
}

export function eventCounts(rows: readonly ClosedRow[]): Record<ClosedRow["event"], number> {
  const counts = { closed: 0, parked: 0, ended: 0 };
  for (const row of rows) {
    counts[row.event] += 1;
  }
  return counts;
}
