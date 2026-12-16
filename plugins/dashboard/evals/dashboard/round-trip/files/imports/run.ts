// Reruns the load for one CSV and rewrites its line in imports/status.jsonl.
// Offline stand-in for the warehouse load: a file loads when every row has the header's column count.
interface Entry {
  id: string;
  status: "imported" | "failed";
  attempts: number;
  rows: number;
  error: string | null;
}

function isEntry(value: unknown): value is Entry {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string" &&
    "attempts" in value &&
    typeof value.attempts === "number"
  );
}

function parse(line: string): Entry | undefined {
  const value: unknown = JSON.parse(line);
  return isEntry(value) ? value : undefined;
}

const file = Bun.argv[2];
if (file === undefined) {
  console.error("usage: bun imports/run.ts reports/<file>.csv");
  process.exit(2);
}
const statusPath = new URL("status.jsonl", import.meta.url);
const entries = (await Bun.file(statusPath).text())
  .split("\n")
  .filter(Boolean)
  .map(parse)
  .filter((e): e is Entry => e !== undefined);
const entry = entries.find((e) => e.id === file);
if (entry === undefined) {
  console.error(`${file}: not in status.jsonl`);
  process.exit(1);
}
const rows = (await Bun.file(file).text())
  .trim()
  .split("\n")
  .map((r) => r.split(","));
const width = rows[0]?.length ?? 0;
const bad = rows.findIndex((r) => r.length !== width);
entry.attempts += 1;
if (bad === -1) {
  Object.assign(entry, { status: "imported", rows: rows.length - 1, error: null });
} else {
  const count = rows[bad]?.length ?? 0;
  Object.assign(entry, {
    status: "failed",
    rows: 0,
    error: `row ${bad + 1}: column count ${count}, expected ${width}`,
  });
}
await Bun.write(statusPath, `${entries.map((e) => JSON.stringify(e)).join("\n")}\n`);
console.log(`${file}: ${entry.status}${entry.error === null ? "" : ` (${entry.error})`}`);
