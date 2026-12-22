// Writes one JSON argv per file: cases/real (gathered from callers) and cases/edge (hand-written and generated).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "../..");
const imported = readFileSync(join(root, "data/budget.csv"), "utf8").trim().split("\n").slice(1).map((line) => {
  const [ref, ...rest] = line.split(",");
  return ["set", ref, "-v", rest.join(","), "-f", "data/sheet.tsv"];
});
const real = [
  // README
  ["set", "B1", "-v=1450"], ["set", "B2", "--value", "=B1*0.3"], ["get", "B2"],
  // test/cell.test.ts
  ["set", "C4", "-v", "12", "-f", "s.tsv"], ["set", "C4", "--value", "13", "-f", "s.tsv"], ["get", "C4", "-f", "s.tsv"], ["set", "c4", "-v", "1"],
  // scripts/import.sh over data/budget.csv
  ...imported,
];

const tokens = ["set", "get", "B1", "c4", "x", "", "-", "--", "-v", "-f", "-v=", "-v=7", "-v==A1", "-v7", "-v=a\nb", "-f=o.tsv", "-fo.tsv",
  "--value", "--file", "--value=", "--value==A1", "--file=o.tsv", "-value", "--v=1", "-x", "-x=1", "--bogus", "--bogus=1", "-V", "-1", "=B1", "-v=-f"];
let seed = 1;
const pick = <T>(list: T[]) => list[(seed = (seed * 48271) % 2147483647) % list.length];
const edge: string[][] = [[], ["set"], ["get"], ["nope", "B1"]];
for (const t of tokens) edge.push(["set", "B1", t], ["set", "B1", "-v", t], ["set", t, "-v", "1"], ["set", "B1", "-v", "1", t], ["get", "B1", t]);
for (let n = 0; n < 1500; n++) edge.push([pick(["set", "set", "get"]), ...Array.from({ length: pick([1, 2, 3, 4, 5]) }, () => pick(tokens))]);

for (const [set, list] of Object.entries({ real, edge })) {
  mkdirSync(join(import.meta.dir, "cases", set), { recursive: true });
  list.forEach((argv, i) => writeFileSync(join(import.meta.dir, "cases", set, `${String(i).padStart(4, "0")}.json`), JSON.stringify(argv)));
}
