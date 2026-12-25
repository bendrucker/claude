#!/usr/bin/env node
// Requests and error rate per day and route across one or more log directories.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// Not parseEvent: it rejects archived lines, which have an epoch-millisecond `ts`,
// a string `status` and sometimes no `route`. The monthly report still counts them.
interface LoggedEvent {
  ts: string | number;
  route?: string;
  status: number | string;
}

interface Row {
  n: number;
  err: number;
}

const dirs = process.argv.length > 2 ? process.argv.slice(2) : ["logs/current"];
const rows = new Map<string, Row>();
for (const dir of dirs) {
  for (const name of readdirSync(dir).filter((n) => n.endsWith(".jsonl")).sort()) {
    for (const line of readFileSync(join(dir, name), "utf8").split("\n")) {
      if (!line.trim()) continue;
      const e = JSON.parse(line) as LoggedEvent;
      const key = `${new Date(e.ts).toISOString().slice(0, 10)} ${e.route || "(none)"}`;
      const row = rows.get(key) ?? { n: 0, err: 0 };
      row.n++;
      if (Number(e.status) >= 500) row.err++;
      rows.set(key, row);
    }
  }
}
for (const key of [...rows.keys()].sort()) {
  const { n, err } = rows.get(key)!;
  console.log(`${key} ${n} req ${((err / n) * 100).toFixed(2)}% err`);
}
