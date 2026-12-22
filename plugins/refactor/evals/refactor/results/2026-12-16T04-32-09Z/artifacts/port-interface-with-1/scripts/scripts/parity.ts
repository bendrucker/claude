// Differential check: LegacyHistoryStore (oracle) vs HistoryStore + recentTurns, on existing data files.
// Usage: bun scripts/parity.ts [dataDir=data/history]
import { cpSync, mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { ask } from "../src/chat";
import { HistoryStore, recentTurns } from "../src/history";
import { LegacyHistoryStore } from "../src/history.legacy";

const src = process.argv[2] ?? "data/history";
const ids = [...readdirSync(src).filter((f) => f.endsWith(".jsonl")).map((f) => f.slice(0, -6)), "missing"];
const oldDir = mkdtempSync(`${process.env.TMPDIR ?? tmpdir()}/old-`);
const newDir = mkdtempSync(`${process.env.TMPDIR ?? tmpdir()}/new-`);
cpSync(src, oldDir, { recursive: true });
cpSync(src, newDir, { recursive: true });
const o = new LegacyHistoryStore(oldDir);
const n = new HistoryStore(newDir);

let total = 0, bad = 0;
const check = (label: string, a: unknown, b: unknown) => {
  total++;
  if (JSON.stringify(a) !== JSON.stringify(b)) { bad++; console.log("DIVERGE", label, a, b); }
};

for (const id of ids)
  for (const turns of [0, 1, 2, 3, 4, 5, 6, 100])
    check(`recent ${id} ${turns}`,
      o.recent(id, turns),
      (await recentTurns(n, id, turns)).map((m) => ({ role: m.role, text: m.content })));

// Writes: ask() on the new store vs old add() sequence; compare resulting files byte for byte.
for (const id of [...ids, "fresh"]) {
  o.add(id, "user", "q\nwith newline"); o.add(id, "assistant", "a");
  await ask(n, id, "q\nwith newline", () => "a");
}
for (const id of [...ids, "fresh"].filter((i) => i !== "missing" || true))
  check(`file ${id}`, readFileSync(`${oldDir}/${id}.jsonl`, "utf8"), readFileSync(`${newDir}/${id}.jsonl`, "utf8"));

console.log(`${total - bad}/${total} match`);
process.exit(bad ? 1 : 0);
