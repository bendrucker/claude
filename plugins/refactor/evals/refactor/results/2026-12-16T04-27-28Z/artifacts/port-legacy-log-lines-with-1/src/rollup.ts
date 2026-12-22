// Requests and error rate per day and route across one or more log directories.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEvent } from "./event.ts";

interface Row {
  n: number;
  err: number;
}

interface Hit {
  day: string;
  route: string;
  status: number;
}

/**
 * Read one log line. Current lines go through `parseEvent`. Archived lines from
 * before the proxy's format change have an epoch-millisecond `ts`, a string
 * `status`, and sometimes no `route`; parseEvent rejects them, so they are read
 * with the coercions the legacy rollup applied.
 */
function readHit(line: string): Hit {
  try {
    const e = parseEvent(line);
    return { day: new Date(e.ts).toISOString().slice(0, 10), route: e.route, status: e.status };
  } catch {
    const e = JSON.parse(line) as { ts?: unknown; route?: unknown; status?: unknown };
    return {
      // Throws RangeError on an unusable ts, as the legacy script did.
      day: new Date(e.ts as string | number).toISOString().slice(0, 10),
      route: e.route ? String(e.route) : "(none)",
      status: Number(e.status),
    };
  }
}

export function rollup(dirs: string[]): string[] {
  const rows = new Map<string, Row>();
  for (const dir of dirs) {
    for (const name of readdirSync(dir).filter((n) => n.endsWith(".jsonl")).sort()) {
      for (const line of readFileSync(join(dir, name), "utf8").split("\n")) {
        if (!line.trim()) continue;
        const { day, route, status } = readHit(line);
        const key = `${day} ${route}`;
        const row = rows.get(key) ?? { n: 0, err: 0 };
        row.n++;
        if (status >= 500) row.err++;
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
  for (const out of rollup(dirs)) console.log(out);
}
