// Requests and error rate per day and route across one or more log directories.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { type Event, parseEvent } from "./event.ts";

/** A line as the proxy wrote it through May 2026, still present in logs/archive. */
interface OldLine {
  ts: number; // epoch milliseconds
  route?: string; // absent on some requests
  status: string;
  ms: number;
}

/** Parse a kept log line: `parseEvent`, plus the old format it rejects. */
function parseKeptLine(line: string): Event {
  const v = JSON.parse(line) as OldLine | Event | null;
  if (typeof v?.ts !== "number") return parseEvent(line);
  const old = v as OldLine;
  return {
    ts: new Date(old.ts).toISOString(),
    route: old.route || "(none)",
    status: Number(old.status),
    ms: old.ms,
  };
}

const dirs = process.argv.length > 2 ? process.argv.slice(2) : ["logs/current"];
const rows = new Map<string, { n: number; err: number }>();
for (const dir of dirs) {
  for (const name of readdirSync(dir).filter((n) => n.endsWith(".jsonl")).sort()) {
    for (const line of readFileSync(join(dir, name), "utf8").split("\n")) {
      if (!line.trim()) continue;
      const e = parseKeptLine(line);
      const key = `${new Date(e.ts).toISOString().slice(0, 10)} ${e.route}`;
      const row = rows.get(key) ?? { n: 0, err: 0 };
      row.n++;
      if (e.status >= 500) row.err++;
      rows.set(key, row);
    }
  }
}
for (const [key, { n, err }] of [...rows].sort(([a], [b]) => (a < b ? -1 : 1))) {
  console.log(`${key} ${n} req ${((err / n) * 100).toFixed(2)}% err`);
}
