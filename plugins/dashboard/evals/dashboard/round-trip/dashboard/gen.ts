// Rebuilds data.json from imports/status.jsonl: bun tmp/dashboards/imports/gen.ts imports/status.jsonl
interface Item {
  id: string;
  status: string;
  attempts: number;
  rows: number;
  error: string | null;
}

function isItem(value: unknown): value is Item {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string" &&
    "status" in value &&
    typeof value.status === "string"
  );
}

function parse(line: string): Item | undefined {
  const value: unknown = JSON.parse(line);
  return isItem(value) ? value : undefined;
}

const source = Bun.argv[2] ?? "imports/status.jsonl";
const items = (await Bun.file(source).text())
  .split("\n")
  .filter(Boolean)
  .map(parse)
  .filter((e): e is Item => e !== undefined)
  .map(({ id, status, attempts, rows, error }) => ({ id, status, attempts, rows, error }))
  .toSorted((a, b) => {
    const failedFirst = Number(b.status === "failed") - Number(a.status === "failed");
    return failedFirst === 0 ? a.id.localeCompare(b.id) : failedFirst;
  });
const totals = {
  imported: items.filter((i) => i.status === "imported").length,
  failed: items.filter((i) => i.status === "failed").length,
};
await Bun.write(
  new URL("data.json", import.meta.url),
  `${JSON.stringify({ generatedAt: new Date().toISOString(), totals, items }, null, 2)}\n`,
);
