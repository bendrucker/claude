import { readFileSync, writeFileSync } from "node:fs";
const path = "tmp/export-port/ledger.json";
const data = JSON.parse(readFileSync(path, "utf8"));
for (const row of data.rows) {
  if (row.status !== "open") continue;
  row.status = "proposed";
  row.note = "--sep/--currency with \\uHHHH: old (gawk 5.3, C locale) prints '?', new prints 'u' plus the digits. Needs sign-off.";
}
writeFileSync(path, JSON.stringify(data, null, 2) + "\n");
