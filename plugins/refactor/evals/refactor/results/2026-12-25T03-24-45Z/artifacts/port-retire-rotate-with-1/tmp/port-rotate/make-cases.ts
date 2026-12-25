import { writeFileSync } from "node:fs";
import { join } from "node:path";

const days = (host: string, n: number) =>
  Array.from({ length: n }, (_, i) => `${host}-202611${String(i + 1).padStart(2, "0")}.tar.gz`);
const mixed = [...days("web", 9), ...days("alpha", 6)];
const sets: Record<string, string[]> = {
  empty: [],
  mixed,
  held: [...mixed, "web-20261101.tar.gz.hold", "web-20261109.tar.gz.hold", "alpha-20261102.tar.gz.hold"],
  hyphen: [...days("db-primary", 6), ...days("db-replica", 6), ...days("db", 6)],
  dotted: days("db.example.com", 9),
  other: [...days("web", 9), ".web-20261201.tar.gz", "-20261101.tar.gz", "notes.txt", "web-2026.tar.gz", "web-20261101.tar.gz.part"],
  spaced: days("my host", 9),
  regex: [...days("a.b", 3), ...days("axb", 3)],
};
const keeps: Record<string, string[]> = {
  default: [],
  ...Object.fromEntries(["0", "1", "3", "4", "5", "99", "", "-1", "abc", "4.5", " 2 ", "+2", "010"].map((k) => [`k=${k}`, ["-k", k]])),
};
let n = 0;
const add = (files: string[], args: string[]) =>
  writeFileSync(join(import.meta.dir, "cases", `${String(++n).padStart(3, "0")}.json`), JSON.stringify({ files, args }));
for (const files of Object.values(sets))
  for (const keep of Object.values(keeps))
    for (const dry of [[], ["-n"]]) add(files, [...dry, ...keep, "{dir}"]);
for (const args of [["{dir}/missing"], ["-k", "4", "{dir}/missing"], ["{dir}/notes.txt"], ["{dir}/notes.txt/x"], [], [""], ["-x", "{dir}"], ["-k"], ["-k2", "{dir}"], ["-nk", "2", "{dir}"], ["--", "{dir}"], ["{dir}", "extra"], ["{dir}", "-k", "2"]])
  add([...mixed, "notes.txt"], args);
console.log(n, "cases");
