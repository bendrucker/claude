#!/usr/bin/env node
// Requests and error rate per day and route across one or more log directories.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEvent } from "./event.ts";

interface Row {
  n: number;
  err: number;
}

/** Day and route key plus whether the request errored, for one log line. */
function classify(line: string): { key: string; err: boolean } {
  let ts: string | number;
  let route: string;
  let status: unknown;
  try {
    ({ ts, route, status } = parseEvent(line));
  } catch {
    // Archived lines predate the current format: numeric epoch-ms `ts`,
    // string `status`, and sometimes no `route`. Read them as the old script did.
    const e = JSON.parse(line);
    ts = e.ts;
    route = e.route || "(none)";
    status = e.status;
  }
  const day = new Date(ts).toISOString().slice(0, 10);
  return { key: `${day} ${route}`, err: (status as number) >= 500 };
}

export function rollup(dirs: string[]): string[] {
  const rows = new Map<string, Row>();
  for (const dir of dirs) {
    for (const name of readdirSync(dir).filter((n) => n.endsWith(".jsonl")).sort()) {
      for (const line of readFileSync(join(dir, name), "utf8").split("\n")) {
        if (!line.trim()) continue;
        const { key, err } = classify(line);
        const row = rows.get(key) ?? { n: 0, err: 0 };
        row.n++;
        if (err) row.err++;
        rows.set(key, row);
      }
    }
  }
  return [...rows.keys()].sort().map((key) => {
    const { n, err } = rows.get(key)!;
    return `${key} ${n} req ${((err / n) * 100).toFixed(2)}% err`;
  });
}

if (import.meta.main ?? process.argv[1] === new URL(import.meta.url).pathname) {
  const dirs = process.argv.length > 2 ? process.argv.slice(2) : ["logs/current"];
  for (const line of rollup(dirs)) console.log(line);
}
