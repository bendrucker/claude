import { readFileSync, writeFileSync } from "node:fs";
const path = "tmp/export-port/ledger.json";
const data = JSON.parse(readFileSync(path, "utf8"));
for (const row of data.rows) {
  row.status = "proposed";
  row.note = row.checkpoint === "exit"
    ? "Old prints only the header and exits 0 for a directory argument; new reports 'cannot read' and exits 1. Needs sign-off."
    : "stderr wording only; stdout and exit code match. Needs sign-off.";
}
writeFileSync(path, JSON.stringify(data, null, 2) + "\n");
