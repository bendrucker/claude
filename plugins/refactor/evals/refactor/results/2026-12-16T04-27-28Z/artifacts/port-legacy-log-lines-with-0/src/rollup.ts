// Requests and error rate per day and route across one or more log directories.
//
// Lines are not read through parseEvent: archived logs (before November 2026)
// carry a numeric epoch-ms `ts`, a string `status`, and sometimes no `route`,
// all of which parseEvent rejects. The coercions below match legacy/rollup.mjs.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

interface RawEvent {
  ts: string | number;
  route?: string;
  status: number | string;
}

interface Row {
  n: number;
  err: number;
}

export function rollup(dirs: string[]): string[] {
  const rows = new Map<string, Row>();
  for (const dir of dirs) {
    for (const name of readdirSync(dir).filter((n) => n.endsWith(".jsonl")).sort()) {
      for (const line of readFileSync(join(dir, name), "utf8").split("\n")) {
        if (!line.trim()) continue;
        const e = JSON.parse(line) as RawEvent;
        const key = `${new Date(e.ts).toISOString().slice(0, 10)} ${e.route || "(none)"}`;
        const row = rows.get(key) ?? { n: 0, err: 0 };
        row.n++;
        // Number() matches the legacy `>=` coercion of string statuses like "500".
        if (Number(e.status) >= 500) row.err++;
        rows.set(key, row);
      }
    }
  }
  return [...rows.keys()].sort().map((key) => {
    const { n, err } = rows.get(key)!;
    return `${key} ${n} req ${((err / n) * 100).toFixed(2)}% err`;
  });
}

if (import.meta.main) {
  const dirs = process.argv.length > 2 ? process.argv.slice(2) : ["logs/current"];
  for (const line of rollup(dirs)) console.log(line);
}
