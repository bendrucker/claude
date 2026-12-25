// Writes one JSON case per argv: the callers' own invocations, then grammar edge cases.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const seed = "B1\t1450\nB2\t=B1*0.3\nC4\t12\nC4\t13\n-\tdash\n";
const cases: string[][] = [];

// README, test suite, and scripts/import.sh over data/budget.csv
cases.push(["set", "B1", "-v=1450"], ["set", "B2", "--value", "=B1*0.3"], ["get", "B2"]);
cases.push(["set", "C4", "-v", "12", "-f", "s.tsv"], ["set", "C4", "--value", "13", "-f", "s.tsv"]);
cases.push(["get", "C4", "-f", "s.tsv"], ["set", "c4", "-v", "1"]);
for (const line of readFileSync("data/budget.csv", "utf8").trim().split("\n").slice(1)) {
  const [ref, ...rest] = line.split(",");
  cases.push(["set", ref, "-v", rest.join(","), "-f", "data/sheet.tsv"]);
}

// every option spelling crossed with awkward values
const values = ["", "1", "=SUM(B1:B2)", "==", "-5", "-", "--", "-v", "-f=x", "--value=2", "a b", "a=b", "x\ny", "é"];
for (const flag of ["-v", "--value"])
  for (const v of values) cases.push(["set", "B1", flag, v], ["set", "B1", `${flag}=${v}`], ["set", `${flag}=${v}`, "B1"]);
for (const flag of ["-f", "--file"])
  for (const v of ["s.tsv", "=s.tsv", "-s", "data/sheet.tsv", "missing/s.tsv", ""])
    for (const cmd of [["set", "B1", "-v", "7"], ["get", "B1"]]) cases.push([...cmd, flag, v], [...cmd, `${flag}=${v}`]);

// every sequence of up to three tokens after the command
const tokens = ["B1", "B2", "x", "-", "--", "", "-v", "--value", "-v=3", "--value=", "-v3", "-vf", "-f", "-f=s.tsv",
  "-x", "-x=1", "--bogus", "--bogus=1", "--Value=1", "--v=1", "--constructor", "-V", "---value"];
let seqs: string[][] = [[]];
for (let n = 0; n < 3; n++) {
  seqs = seqs.flatMap((s) => tokens.map((t) => [...s, t]));
  if (n < 2) for (const s of seqs) cases.push(["set", ...s], ["get", ...s]);
  else for (const s of seqs.filter((s) => s.includes("B1"))) cases.push(["set", ...s]);
}
cases.push([], ["set"], ["get"], ["del", "B1"], ["del"], ["-v", "set", "B1"], ["get", "Z9"]);

// three-token gets, then longer random sequences (fixed seed), half starting from a valid write
for (const s of seqs.filter((s) => s.includes("B1"))) cases.push(["get", ...s]);
let state = 1;
const pick = <T>(list: T[]) => list[(state = (state * 48271) % 2147483647) % list.length];
for (let n = 0; n < 1500; n++) {
  const head = n % 2 ? [pick(["set", "get"]), "B1", "-v", pick(values)] : [pick(["set", "get"])];
  cases.push([...head, ...Array.from({ length: pick([2, 3, 4]) }, () => pick([...tokens, ...values]))]);
}

mkdirSync("tmp/port-cell/cases", { recursive: true });
const unique = [...new Set(cases.map((c) => JSON.stringify(c)))];
unique.forEach((c, i) => writeFileSync(`tmp/port-cell/cases/${String(i).padStart(5, "0")}.json`, JSON.stringify({ argv: JSON.parse(c), seed })));
console.log(unique.length, "cases");
