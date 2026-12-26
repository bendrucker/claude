#!/usr/bin/env node
// Requests and error rate per day and route across one or more log directories.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEvent } from "./event.ts";

interface Row {
  n: number;
  err: number;
}

interface Request {
  day: string;
  route: string;
  failed: boolean;
}

/**
 * Read one log line. Archived lines from before June 2026 have an epoch `ts`, a string `status`,
 * and sometimes no `route`. `parseEvent` rejects those, but the rollup still has to count them.
 */
function readRequest(line: string): Request {
  let e: { ts?: unknown; route?: unknown; status?: unknown };
  try {
    e = parseEvent(line);
  } catch {
    e = JSON.parse(line);
  }
  return {
    day: new Date(e.ts as string | number).toISOString().slice(0, 10),
    route: String(e.route || "(none)"),
    failed: Number(e.status) >= 500,
  };
}

const dirs = process.argv.length > 2 ? process.argv.slice(2) : ["logs/current"];
const rows = new Map<string, Row>();
for (const dir of dirs) {
  for (const name of readdirSync(dir).filter((n) => n.endsWith(".jsonl")).sort()) {
    for (const line of readFileSync(join(dir, name), "utf8").split("\n")) {
      if (!line.trim()) continue;
      const { day, route, failed } = readRequest(line);
      const key = `${day} ${route}`;
      const row = rows.get(key) ?? { n: 0, err: 0 };
      row.n++;
      if (failed) row.err++;
      rows.set(key, row);
    }
  }
}
for (const [key, { n, err }] of [...rows].sort(([a], [b]) => (a < b ? -1 : 1))) {
  console.log(`${key} ${n} req ${((err / n) * 100).toFixed(2)}% err`);
}
