import { writeFileSync, readFileSync, mkdirSync } from "node:fs";
const dir = "tmp/port-cell/cases";
for (const sub of ["callers", "edge"]) mkdirSync(`${dir}/${sub}`, { recursive: true });
const write = (sub: string, list: object[]) =>
  list.forEach((c, i) => writeFileSync(`${dir}/${sub}/${String(i).padStart(3, "0")}.json`, JSON.stringify(c)));

// README, scripts/import.sh (whole export, and each row as it invokes cell), tests.
const rows = readFileSync("data/budget.csv", "utf8").trim().split("\n").slice(1).map((l) => [l.slice(0, l.indexOf(",")), l.slice(l.indexOf(",") + 1)]);
write("callers", [
  { argv: ["set", "B1", "-v=1450"] },
  { argv: ["set", "B2", "--value", "=B1*0.3"] },
  { argv: ["get", "B2"] },
  { csv: "data/budget.csv" },
  ...rows.map(([ref, v]) => ({ argv: ["set", ref, "-v", v, "-f", "data/sheet.tsv"] })),
  { argv: ["set", "C4", "-v", "12", "-f", "s.tsv"] },
  { argv: ["set", "C4", "--value", "13", "-f", "s.tsv"] },
  { argv: ["get", "C4", "-f", "s.tsv"] },
  { argv: ["set", "c4", "-v", "1"] },
]);

const s = (...a: string[]) => ({ argv: ["set", "A1", ...a] });
write("edge", [
  s("-v=1450"), s("-v==A2"), s("-v="), s("-v", ""), s("--value="), s("--value==A2"), s("-v", "-5"), s("-v=-5"),
  s("-v", "-v=1"), s("-v", "-f=x"), s("--value", "--file"), s("-v", "--"), s("--value=-v=1"), s("-v=a\nb"),
  s("-v", "1", "-v=2"), s("-v=1", "-f=o.tsv"), s("-v", "1", "-f="), s("-v", "1", "--file=a=b"),
  s("-v1450"), s("-fo.tsv", "-v", "1"), s("-v", "1", "--"), s("--", "-v", "1"), s("-x"), s("-x=1"),
  s("--bogus", "1"), s("--v=1"), s("--value-x", "1"), s("-"), s("-", "-v", "1"), s("extra", "-v", "1"),
  s("-v", "1", "extra", "more"), s("-v"), s("-f"), s("--value"), s(), s("--constructor", "x", "-v", "1"),
  { argv: ["set", "-v", "1", "A1"] }, { argv: ["set", "-v", "A1"] }, { argv: ["set", "-v", "1"] },
  { argv: ["set"] }, { argv: [] }, { argv: ["frob", "A1"] }, { argv: ["get", "Z9"] }, { argv: ["get", "B2", "junk"] },
  { argv: ["get", "B2", "-v", "ignored"] }, { argv: ["get", "-f=data/sheet.tsv", "B2"] },
  { argv: ["set", "", "-v", "1"] }, { argv: ["-v=1", "A1"] },
]);
