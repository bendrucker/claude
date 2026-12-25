const file = "tmp/late-fees/ledger.json";
const ledger = await Bun.file(file).json();
for (const row of ledger.rows) {
  if (row.status !== "open") continue;
  if (row.fingerprint.startsWith("stderr:")) row.note = "proposed exempt: same exit code and stdout, only the message wording differs";
  else if (row.example.endsWith("nan.csv")) row.note = "proposed exempt: amount '-nan' prints +nan instead of -nan";
}
await Bun.write(file, JSON.stringify(ledger, null, 2) + "\n");
