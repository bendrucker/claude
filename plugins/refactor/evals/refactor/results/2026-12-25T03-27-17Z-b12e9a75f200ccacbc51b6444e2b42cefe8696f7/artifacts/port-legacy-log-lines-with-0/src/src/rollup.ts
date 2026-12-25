// Requests and error rate per day and route across one or more log directories.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { type Event, parseEvent } from "./event.ts";

// Archived lines can have an epoch-millisecond ts, a string status, and no route.
function readEvent(line: string): Event {
  const raw = JSON.parse(line);
  if (typeof raw?.ts !== "number") return parseEvent(line);
  const event = parseEvent(
    JSON.stringify({
      ...raw,
      ts: new Date(raw.ts).toISOString(),
      status: Number(raw.status),
      route: raw.route ?? "/",
    }),
  );
  return { ...event, route: raw.route ?? "(none)" };
}

const dirs = process.argv.length > 2 ? process.argv.slice(2) : ["logs/current"];
const rows = new Map<string, { n: number; err: number }>();
for (const dir of dirs) {
  for (const name of readdirSync(dir).filter((n) => n.endsWith(".jsonl")).sort()) {
    for (const line of readFileSync(join(dir, name), "utf8").split("\n")) {
      if (!line.trim()) continue;
      const e = readEvent(line);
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
