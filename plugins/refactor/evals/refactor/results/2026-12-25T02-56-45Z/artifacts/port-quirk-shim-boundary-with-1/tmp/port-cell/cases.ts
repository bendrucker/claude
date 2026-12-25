import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
const csv = readFileSync("data/budget.csv", "utf8").trim().split("\n").slice(1).map((l) => [l.slice(0, l.indexOf(",")), l.slice(l.indexOf(",") + 1)]);
const stored = csv.map(([r, c]) => `${r}\t${c}\n`).join("") + "B1\t1500\nC1\t\nC2\ta\tb\n";
const argvs: string[][] = [
  // README, import.sh, tests
  ["set", "B1", "-v=1450"], ["set", "B2", "--value", "=B1*0.3"], ["get", "B2"],
  ...csv.map(([r, c]) => ["set", r, "-v", c, "-f", "data/sheet.tsv"]),
  ...csv.map(([r]) => ["get", r]),
  ["set", "C4", "-v", "12", "-f", "s.tsv"], ["set", "C4", "--value", "13", "-f", "s.tsv"], ["get", "C4", "-f", "s.tsv"], ["set", "c4", "-v", "1"],
];
// edge cases: every option spelling and error path
for (const v of ["x", "", "=A1", "==", "-5", "-v", "--", "--file", "a b", "a\nb", "ü"]) {
  argvs.push(["set", "A1", "-v", v], ["set", "A1", "--value", v], ["set", "A1", `-v=${v}`], ["set", "A1", `--value=${v}`], ["set", "A1", `-v${v}`]);
}
for (const rest of [
  [], ["A1"], ["A1", "extra"], ["A1", "B2", "C3"], ["extra", "A1"], ["a1"], ["-"], ["", "A1"], ["--", "A1"], ["A1", "--"], ["A1", "-x"], ["A1", "--bogus"], ["A1", "--bogus=1"],
  ["A1", "-x=1"], ["A1", "-v"], ["A1", "--value"], ["A1", "-f"], ["A1", "--file"], ["A1", "-value", "1"], ["A1", "-fs.tsv"], ["A1", "--v", "1"], ["A1", "-V", "1"],
  ["A1", "--Value=1"], ["A1", "-5"], ["A1", "--constructor", "z"], ["A1", "--constructor=z"], ["A1", "--constructor"], ["A1", "--toString=1"], ["A1", "--__proto__=1"],
  ["A1", "-v", "1", "-v", "2"], ["A1", "-f", "a.tsv", "--file=b.tsv"], ["-v", "1", "A1"], ["--file=s.tsv", "A1"], ["A1", "-v", "-f=x"], ["A1", "-f", "-v=x"],
  ["A1", "-f="], ["A1", "--file", ""], ["A1", "--file=-"], ["Z9"], ["B1"], ["C1"], ["C2"], ["-x", "-v"], ["A1", "B1", "--bogus"],
]) for (const cmd of ["set", "get"]) argvs.push([cmd, ...rest], [cmd, ...rest, "-v", "7"]);
argvs.push([], ["del", "A1"], ["del"], ["-v", "1"], ["--bogus"]);
mkdirSync("tmp/port-cell/cases", { recursive: true });
let n = 0;
const seen = new Set<string>();
for (const argv of argvs) for (const sheet of [stored, null]) {
  const body = JSON.stringify({ argv, sheet });
  if (!seen.has(body)) { seen.add(body); writeFileSync(`tmp/port-cell/cases/${String(n++).padStart(4, "0")}.json`, body); }
}
console.log(n, "cases");
