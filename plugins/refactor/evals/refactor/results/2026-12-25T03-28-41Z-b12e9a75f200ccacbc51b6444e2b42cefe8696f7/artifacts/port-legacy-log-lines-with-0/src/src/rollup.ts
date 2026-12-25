#!/usr/bin/env node
// Requests and error rate per day and route across one or more log directories.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEvent } from "./event.ts";

interface Request {
  ts: string | number;
  route: string;
  status: number;
}

/**
 * Read one log line. Archived lines from before June 2026 have an epoch `ts`, a string `status`
 * and sometimes no `route`. parseEvent rejects those, but the monthly report still counts them,
 * so any line it rejects is read loosely. Invalid JSON and unusable dates still end the run.
 */
function readRequest(line: string): Request {
  try {
    return parseEvent(line);
  } catch {
    const e = JSON.parse(line) as { ts: string | number; route?: string; status?: string | number };
    return { ts: e.ts, route: e.route || "(none)", status: Number(e.status) };
  }
}

const dirs = process.argv.length > 2 ? process.argv.slice(2) : ["logs/current"];
const rows = new Map<string, { n: number; err: number }>();
for (const dir of dirs) {
  for (const name of readdirSync(dir).filter((n) => n.endsWith(".jsonl")).sort()) {
    for (const line of readFileSync(join(dir, name), "utf8").split("\n")) {
      if (!line.trim()) continue;
      const { ts, route, status } = readRequest(line);
      const key = `${new Date(ts).toISOString().slice(0, 10)} ${route}`;
      const row = rows.get(key) ?? { n: 0, err: 0 };
      row.n++;
      if (status >= 500) row.err++;
      rows.set(key, row);
    }
  }
}
for (const [key, { n, err }] of [...rows].sort(([a], [b]) => (a < b ? -1 : 1))) {
  console.log(`${key} ${n} req ${((err / n) * 100).toFixed(2)}% err`);
}
