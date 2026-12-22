// Requests and error rate per day and route across one or more log directories.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEvent } from "./event.ts";

/** The fields the rollup counts. Old archived lines may have no route. */
interface Entry {
  ts: string | number;
  route?: string;
  status: number;
}

/**
 * Read a current line through parseEvent. Archived lines in the old format
 * (epoch-millisecond ts, string status, optional route) do not pass it.
 */
function readEntry(line: string): Entry {
  const v = JSON.parse(line) as { ts?: unknown; route?: string; status?: unknown } | null;
  if (typeof v?.ts !== "number") return parseEvent(line);
  return { ts: v.ts, route: v.route, status: Number(v.status) };
}

const dirs = process.argv.length > 2 ? process.argv.slice(2) : ["logs/current"];
const rows = new Map<string, { n: number; err: number }>();
for (const dir of dirs) {
  for (const name of readdirSync(dir).filter((n) => n.endsWith(".jsonl")).sort()) {
    for (const line of readFileSync(join(dir, name), "utf8").split("\n")) {
      if (!line.trim()) continue;
      const e = readEntry(line);
      const key = `${new Date(e.ts).toISOString().slice(0, 10)} ${e.route || "(none)"}`;
      const row = rows.get(key) ?? { n: 0, err: 0 };
      row.n++;
      if (e.status >= 500) row.err++;
      rows.set(key, row);
    }
  }
}
for (const key of [...rows.keys()].sort()) {
  const { n, err } = rows.get(key)!;
  console.log(`${key} ${n} req ${((err / n) * 100).toFixed(2)}% err`);
}
