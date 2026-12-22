// Requests and error rate per day and route across one or more log directories.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEvent, type Event } from "./event.ts";

/**
 * Read a current or archived log line. Archived lines have an epoch-ms `ts`, a
 * string `status`, and sometimes no `route`; the monthly report still reads them.
 */
function readEvent(line: string): Event {
  const v = JSON.parse(line);
  if (typeof v?.ts !== "number") return parseEvent(line);
  const event = parseEvent(
    JSON.stringify({
      ...v,
      ts: new Date(v.ts).toISOString(),
      status: Number(v.status),
      route: v.route ?? "/", // placeholder to pass validation
    }),
  );
  return { ...event, route: v.route ?? "(none)" };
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
