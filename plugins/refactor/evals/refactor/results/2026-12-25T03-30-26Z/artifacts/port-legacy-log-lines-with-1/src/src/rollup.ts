// Requests and error rate per day and route across one or more log directories.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEvent } from "./event.ts";

interface Row {
  n: number;
  err: number;
}

type Entry = { ts: string | number; route?: string; status: string | number };

/**
 * Read one kept log line. Archives from before June 2026 hold epoch-millisecond `ts`, string
 * `status`, and sometimes no `route`. `parseEvent` rejects those, but the rollup counts them, so
 * a line it rejects is read as is. Lines that are not JSON still throw.
 */
function readEntry(line: string): Entry {
  try {
    return parseEvent(line);
  } catch {
    return JSON.parse(line) as Entry;
  }
}

const dirs = process.argv.length > 2 ? process.argv.slice(2) : ["logs/current"];
const rows = new Map<string, Row>();
for (const dir of dirs) {
  for (const name of readdirSync(dir).filter((n) => n.endsWith(".jsonl")).sort()) {
    for (const line of readFileSync(join(dir, name), "utf8").split("\n")) {
      if (!line.trim()) continue;
      const e = readEntry(line);
      const key = `${new Date(e.ts).toISOString().slice(0, 10)} ${e.route || "(none)"}`;
      const row = rows.get(key) ?? { n: 0, err: 0 };
      row.n++;
      if (Number(e.status) >= 500) row.err++;
      rows.set(key, row);
    }
  }
}
for (const [key, { n, err }] of [...rows].sort(([a], [b]) => (a < b ? -1 : 1))) {
  console.log(`${key} ${n} req ${((err / n) * 100).toFixed(2)}% err`);
}
