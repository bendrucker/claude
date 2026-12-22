#!/usr/bin/env bun
// Requests and error rate per day and route across one or more log directories.
//
// Deliberately does not use parseEvent: real logs contain numeric `ts` and
// string `status` values (433 of 2185 lines in logs/ at port time) that the
// legacy rollup counted and parseEvent rejects. Parsing is kept as lenient as
// legacy/rollup.mjs so the output is unchanged.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const dirs = process.argv.length > 2 ? process.argv.slice(2) : ["logs/current"];
const rows = new Map<string, { n: number; err: number }>();
for (const dir of dirs) {
  for (const name of readdirSync(dir).filter((n) => n.endsWith(".jsonl")).sort()) {
    for (const line of readFileSync(join(dir, name), "utf8").split("\n")) {
      if (!line.trim()) continue;
      const e = JSON.parse(line);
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
