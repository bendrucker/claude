const path = "tmp/port-cell/edge/ledger.json";
const ledger = await Bun.file(path).json();
for (const row of ledger.rows) {
  row.status = "proposed";
  row.note = row.example.endsWith("900.json") ? "new rejects --constructor, old accepted and ignored it"
    : row.example.endsWith("248.json") ? "same ENOENT crash on -f \"\"; only the source line number in the trace differs"
    : "same exit code; strict's error: wording replaces cell:";
}
await Bun.write(path, JSON.stringify(ledger, null, 2));
