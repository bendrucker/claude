import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// Real: README, tests, and the calls scripts/import.sh makes for data/budget.csv.
const rows = readFileSync("data/budget.csv", "utf8").trim().split("\n").slice(1);
const real = [
  ["set", "B1", "-v=1450"], ["set", "B2", "--value", "=B1*0.3"], ["get", "B2"],
  ["set", "C4", "-v", "12", "-f", "s.tsv"], ["set", "C4", "--value", "13", "-f", "s.tsv"],
  ["get", "C4", "-f", "s.tsv"], ["set", "c4", "-v", "1"],
  ...rows.map((r) => ["set", r.slice(0, r.indexOf(",")), "-v", r.slice(r.indexOf(",") + 1), "-f", "data/sheet.tsv"]),
];

// Generated: every sequence of up to three of these tokens after `set` and `get`.
const tokens = ["A1", "x", "-", "", "-v", "-f", "--value", "--file", "-v=", "-v==1", "-v=a b", "-f=o.tsv",
  "--value=", "--value=-v", "--file=o.tsv", "-v1", "-value", "-vf", "--", "--v", "-x", "--nope", "-5", "-V"];
let seqs: string[][] = [[]];
const edge: string[][] = [[], ["nope", "A1"]];
for (let n = 0; n <= 3; n++) {
  for (const s of seqs) edge.push(["get", ...s], ["set", ...s]);
  seqs = seqs.flatMap((s) => tokens.map((t) => [...s, t]));
}
edge.push(["set", "A1", "-v", "line1\nline2"], ["set", "A1", "-v=l1\nl2"], ["set", "--constructor", "y", "A1", "-v", "1"]);

for (const [name, list] of Object.entries({ real, edge })) {
  mkdirSync(join("tmp/port-cell", name), { recursive: true });
  list.forEach((c, i) => writeFileSync(join("tmp/port-cell", name, `${String(i).padStart(5, "0")}.json`), JSON.stringify(c)));
  console.log(name, list.length);
}
