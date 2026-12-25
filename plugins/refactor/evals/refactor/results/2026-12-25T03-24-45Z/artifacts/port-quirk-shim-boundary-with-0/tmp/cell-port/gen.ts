// Writes one JSON case per file into tmp/cell-port/cases: caller invocations, edge cases, seeded random argv.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const seed = "B1\t1450\nB2\t=B1*0.3\nB1\t1500\nC1\t\n";
const cases: { argv: string[]; seed: string | null }[] = [];
const add = (argv: string[], s: string | null = seed) => cases.push({ argv, seed: s });

// README
add(["set", "B1", "-v=1450"]);
add(["set", "B2", "--value", "=B1*0.3"]);
add(["get", "B2"]);
// scripts/import.sh over data/budget.csv
for (const line of readFileSync("data/budget.csv", "utf8").trim().split("\n").slice(1)) {
  const at = line.indexOf(",");
  add(["set", line.slice(0, at), "-v", line.slice(at + 1), "-f", "s.tsv"]);
}
// test/cell.test.ts
add(["set", "C4", "-v", "12", "-f", "s.tsv"]);
add(["set", "C4", "--value", "13", "-f", "s.tsv"]);
add(["get", "C4", "-f", "s.tsv"]);
add(["set", "c4", "-v", "1"]);

// edge cases
const flags = ["-v", "-f", "--value", "--file"];
const values = ["", "x", "=1", "==A1", "-", "--", "-5", "-v", "--file", "a=b", "a b", "line1\nline2", "s.tsv"];
for (const flag of flags) {
  for (const v of values) {
    add(["set", "A1", flag, v]);
    add(["set", "A1", `${flag}=${v}`]);
    add(["set", "A1", "-v", "1", `${flag}${v}`]);
  }
  add(["set", "A1", flag]);
  add(["get", "B1", flag]);
}
for (const token of ["--", "-", "-x", "-x=1", "--bogus", "--bogus=1", "--v=1", "--f", "-value", "--Value", "-V", "--value_x",
  "--constructor", "--constructor=1", "--to-string", "--__proto__", "---value", "-1", "extra", ""]) {
  add(["get", "B1", token]);
  add([token, "get", "B1"]);
  add(["get", token, "B1"]);
  add(["set", "A1", token, "z", "-v", "1"]);
}
for (const s of [seed, null, ""]) for (const ref of ["B1", "B2", "C1", "Z9"]) add(["get", ref], s);
add([]);
add(["set"]);
add(["get"]);
add(["del", "B1"]);
add(["set", "A1"]);
add(["get", "B1", "B2"]);
add(["set", "A1", "A2", "-v", "1"]);
add(["-v", "1", "set", "A1"]);
add(["set", "-v", "1", "A1"]);
add(["set", "A1", "-v", "1", "-v", "2"]);
add(["get", "B1", "-f", "missing.tsv"]);
add(["get", "B1", "-f", "data"]);
add(["set", "A1", "-v", "1", "-f", "no/such/dir.tsv"]);

// random argv from a fixed seed
let state = 20261225;
const pick = <T>(list: T[]) => list[(state = (state * 48271) % 2147483647) % list.length];
const pool = ["set", "get", "A1", "B1", "B2", "-v", "-f", "--value", "--file", "-v=1", "-v==2", "-v=", "-f=s.tsv",
  "--value=3", "--value=", "-v4", "-fs.tsv", "--", "-", "-x", "--bogus", "--constructor", "s.tsv", "=SUM(B1:B2)", "", "1"];
for (let i = 0; i < 1500; i++) {
  const argv = Array.from({ length: pick([1, 2, 3, 4, 5, 6]) }, () => pick(pool));
  add(i % 2 ? [pick(["set", "get"]), pick(["A1", "B1"]), ...argv] : argv);
}

rmSync("tmp/cell-port/cases", { recursive: true, force: true });
mkdirSync("tmp/cell-port/cases", { recursive: true });
cases.forEach((c, i) => writeFileSync(`tmp/cell-port/cases/${String(i).padStart(5, "0")}.json`, JSON.stringify(c)));
console.log(`${cases.length} cases`);
