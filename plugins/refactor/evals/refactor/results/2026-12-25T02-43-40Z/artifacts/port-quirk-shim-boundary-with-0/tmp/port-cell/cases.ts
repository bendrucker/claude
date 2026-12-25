import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const repo = resolve(import.meta.dir, "../..");
type Case = { argv: string[]; seed?: string; importCsv?: string };
const emit = (set: string, cases: Case[]) => {
  const dir = join(import.meta.dir, "cases", set);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  cases.forEach((c, i) => writeFileSync(join(dir, `${String(i).padStart(3, "0")}.json`), JSON.stringify(c)));
};
const w = (s: string) => s.split(" ");
const seed = "B1\t1450\nB2\t=B1*0.3\nC4\t12\n";
const csv = readFileSync(join(repo, "data/budget.csv"), "utf8");

// Inputs real callers pass: README, scripts/import.sh with data/budget.csv, test/cell.test.ts.
emit("callers", [
  { argv: w("set B1 -v=1450") },
  { argv: ["set", "B2", "--value", "=B1*0.3"] },
  { argv: w("get B2"), seed },
  { argv: [], importCsv: csv },
  { argv: ["sheet.tsv"], importCsv: csv },
  ...csv.trim().split("\n").slice(1).map((line) => {
    const [ref, ...rest] = line.split(",");
    return { argv: ["set", ref, "-v", rest.join(","), "-f", "data/sheet.tsv"] };
  }),
  { argv: w("set C4 -v 12 -f s.tsv") },
  { argv: w("set C4 --value 13 -f s.tsv"), seed },
  { argv: w("get C4 -f data/sheet.tsv"), seed },
  { argv: w("set c4 -v 1") },
]);

// Generated: every pairing of a command shape with an option spelling, plus odd shapes.
const values = ["", "1", "=B1*0.3", "==", "-5", "-", "--", "-v", "-v=2", "--value=3", "-f=x", "a b", "x=y", "a\nb", "Rent"];
const spell = (s: string, l: string, v: string) => [[`-${s}`, v], [`-${s}=${v}`], [`--${l}`, v], [`--${l}=${v}`]];
const generated: Case[] = [];
for (const v of values) {
  for (const o of spell("v", "value", v)) generated.push({ argv: ["set", "B1", ...o] }, { argv: ["set", ...o, "B1", "extra"] });
}
for (const f of ["s.tsv", "data/sheet.tsv", "", "-", "-v", "a=b", "=eq"]) {
  for (const o of spell("f", "file", f)) generated.push({ argv: ["set", "B1", "-v", "9", ...o], seed }, { argv: ["get", "B1", ...o], seed });
}
for (const line of [
  "get B1", "get Z9", "get B1 extra", "get B1 B2", "get B1 -", "get extra B1", "get B1 -v ignored",
  "set B1 -v 1 extra more", "set B1 extra -v=2", "set B1", "set B1 -v", "set B1 --value", "get B1 -f", "set -v 1",
  "set b1 -v 1", "del B1", "B1", "set B1 -v 1 -v=2", "set B1 -x", "set B1 -x=1", "set B1 --nope v",
  "set B1 extra --nope", "set B1 -V 1", "set B1 --Value 1", "set B1 --v 1", "-v 1 set B1", "set -5 -v 1",
]) generated.push({ argv: w(line), seed });
generated.push({ argv: [] }, { argv: ["set"] }, { argv: ["set", "", "-v", "1"] }, { argv: ["set", "", "B1", "-v", "1"] });
generated.push({ argv: [], importCsv: 'ref,contents\nA1,\nA2,-5\nA3,-v=2\nA4,a,b\nA5,"q"\nA6,x\r\n' });
generated.push({ argv: [], importCsv: "ref,contents\n\n" }, { argv: [], importCsv: "bad,1\n" });
emit("generated", generated);

// Inputs the old parser rejected (or, for --constructor, silently swallowed) that may now differ.
emit("edges", [
  "set B1 -v1450", "set B1 -v 1 -fother.tsv", "set -- B1 -v 1", "set B1 -v 1 --", "get B1 -- x",
  "get B1 --constructor x",
].map((line) => ({ argv: w(line), seed })));
