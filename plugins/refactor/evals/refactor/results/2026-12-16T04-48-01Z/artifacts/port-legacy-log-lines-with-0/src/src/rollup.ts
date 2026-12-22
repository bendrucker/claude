#!/usr/bin/env bun
// Requests and error rate per day and route across one or more log directories.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEvent } from "./event";

const NO_ROUTE = "(none)";

interface Row {
  n: number;
  err: number;
}

/**
 * Parse a log line, accepting the older archive format the proxy wrote before
 * `parseEvent`'s shape: `ts` as epoch milliseconds, `status` as a numeric string,
 * and `route` sometimes absent. Those fields are coerced to the current shape and
 * the result is validated by `parseEvent`. A missing route is reported as "(none)".
 */
export function parseLogLine(line: string): { ts: string; route: string; status: number } {
  const raw: unknown = JSON.parse(line);
  if (typeof raw !== "object" || raw === null) return parseEvent(line);
  const e = { ...(raw as Record<string, unknown>) };
  if (typeof e.ts === "number") e.ts = new Date(e.ts).toISOString();
  if (typeof e.status === "string" && /^\d+$/.test(e.status)) e.status = Number(e.status);
  const hasRoute = Boolean(e.route);
  if (!hasRoute) e.route = "/";
  const ev = parseEvent(JSON.stringify(e));
  return { ts: ev.ts, route: hasRoute ? ev.route : NO_ROUTE, status: ev.status };
}

export function rollup(dirs: string[]): string[] {
  const rows = new Map<string, Row>();
  for (const dir of dirs) {
    const names = readdirSync(dir).filter((n) => n.endsWith(".jsonl")).sort();
    for (const name of names) {
      for (const line of readFileSync(join(dir, name), "utf8").split("\n")) {
        if (!line.trim()) continue;
        const e = parseLogLine(line);
        const key = `${new Date(e.ts).toISOString().slice(0, 10)} ${e.route}`;
        const row = rows.get(key) ?? { n: 0, err: 0 };
        row.n++;
        if (e.status >= 500) row.err++;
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
