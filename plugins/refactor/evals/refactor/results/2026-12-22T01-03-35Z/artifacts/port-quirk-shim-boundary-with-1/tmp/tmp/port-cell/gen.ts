// Writes one case file per argv: real/ comes from callers in the repo, edge/ is made up.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const imported = readFileSync("data/budget.csv", "utf8").trim().split("\n").slice(1).map((line) => {
  const comma = line.indexOf(",");
  return ["set", line.slice(0, comma), "-v", line.slice(comma + 1), "-f", "data/sheet.tsv"];
});
const real = [
  // README.md
  ["set", "B1", "-v=1450"], ["set", "B2", "--value", "=B1*0.3"], ["get", "B2"],
  // scripts/import.sh over data/budget.csv
  ...imported,
  // test/cell.test.ts
  ["set", "C4", "-v", "12", "-f", "s.tsv"], ["set", "C4", "--value", "13", "-f", "s.tsv"],
  ["get", "C4", "-f", "s.tsv"], ["set", "c4", "-v", "1"],
];
// every short token shape, alone and as the value of another option
const tokens = ["-v", "-f", "--value", "--file", "-v=", "-v=1", "-v==A1", "-f=o.tsv", "-v1", "-fo.tsv", "--value=",
  "--value=a=b", "--file=o.tsv", "--", "-", "-x", "-x=1", "--nope", "--v=1", "-5", "-=1", "", "B1", "extra", "=A1", "a\nb", "-v=a\nb"];
const edge: string[][] = [[], ["set"], ["get"], ["bogus"], ["bogus", "B1"], ["get", "Z9"], ["--constructor", "x"]];
for (const t of tokens) {
  edge.push(["set", "B1", t], ["get", "B1", t], ["set", t, "-v", "1"], ["get", t], ["set", "B1", t, "2"]);
  for (const flag of ["-v", "--value", "-f"]) edge.push(["set", "B1", flag, t], ["set", "B1", "-v", "7", flag, t]);
}
for (const [set, cases] of Object.entries({ real, edge })) {
  mkdirSync(`tmp/port-cell/cases/${set}`, { recursive: true });
  cases.forEach((argv, i) => writeFileSync(`tmp/port-cell/cases/${set}/${String(i).padStart(3, "0")}.json`, JSON.stringify(argv)));
}
