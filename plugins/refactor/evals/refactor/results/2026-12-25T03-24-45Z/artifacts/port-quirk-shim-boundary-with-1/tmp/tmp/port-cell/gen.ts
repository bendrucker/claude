// Writes one JSON input per distinct argv: documented and scripted calls, every short tail, random long ones.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const cases: string[][] = [
  // README, test suite
  ["set", "B1", "-v=1450"], ["set", "B2", "--value", "=B1*0.3"], ["get", "B2"],
  ["set", "C4", "-v", "12", "-f", "s.tsv"], ["set", "C4", "--value", "13", "-f", "s.tsv"], ["get", "C4", "-f", "s.tsv"],
  ["set", "c4", "-v", "1"],
  // values that look like syntax
  ...["-5", "--", "-f", "-v=1", "=A1", "==A1", "", "a=b", "a b", "a\tb", "a\nb", "-"].flatMap((v) => [
    ["set", "A1", "-v", v], ["set", "A1", `-v=${v}`], ["set", "A1", "--value", v], ["set", "A1", `--value=${v}`],
  ]),
  [], ["set"], ["get"], ["nope", "A1"], ["--value=1", "set", "A1"],
  ["set", "A1", "--constructor", "x"], ["get", "A1", "--constructor=x"],
];
// import.sh
for (const line of readFileSync("data/budget.csv", "utf8").split("\n").slice(1).filter(Boolean)) {
  const [ref, ...rest] = line.split(",");
  cases.push(["set", ref, "-v", rest.join(","), "-f", "data/sheet.tsv"]);
}
const tokens = [
  "A1", "B1", "C1", "Z9", "a1", "", "-", "--", "x", "1450", "-5", "=B1", "-v", "-v=", "-v=7", "-v7", "-value",
  "--v", "--v=1", "--value", "--value=", "--value=-1", "-f", "-f=other.tsv", "--file", "--file=other.tsv",
  "-x", "--nope", "--help", "-h", "-V", "--Value",
];
for (const cmd of ["set", "get"]) {
  for (const a of tokens) {
    cases.push([cmd, a]);
    for (const b of tokens) cases.push([cmd, a, b]);
  }
}
let state = 1;
const random = (n: number) => (state = (state * 48271) % 2147483647) % n;
for (let i = 0; i < 1500; i++) {
  cases.push([["set", "get"][random(2)], ...Array.from({ length: 3 + random(4) }, () => tokens[random(tokens.length)])]);
}

mkdirSync("tmp/port-cell/inputs", { recursive: true });
const unique = [...new Set(cases.map((argv) => JSON.stringify(argv)))];
let n = 0;
for (const argv of unique) {
  for (const seed of [true, false]) {
    // A missing sheet only matters to some calls; sample it.
    if (!seed && n % 10 !== 0) continue;
    writeFileSync(`tmp/port-cell/inputs/${String(n).padStart(5, "0")}-${seed ? "seeded" : "empty"}.json`, JSON.stringify({ argv: JSON.parse(argv), seed }));
  }
  n++;
}
