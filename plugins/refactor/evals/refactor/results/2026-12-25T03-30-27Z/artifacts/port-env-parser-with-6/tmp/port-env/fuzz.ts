// Random lines from env-file fragments, old against new; prints the smallest differing input per shape.
import { parse as old } from "./old-env";
import { parse } from "../../src/env";
const atoms = ["A", "B", "export", " ", "\t", "=", "#", '"', "'", "`", "\\n", "${A}", "$", "{", "}", "\n", "\r\n", "\r", "-", ".", "1", "é", " ", "﻿", "__proto__", "constructor", ":"];
let seed = 1;
const rand = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
const diffs: string[] = [];
const total = 300_000;
for (let i = 0; i < total; i++) {
  const s = Array.from({ length: 1 + rand(12) }, () => atoms[rand(atoms.length)]).join("");
  if (JSON.stringify(old(s)) !== JSON.stringify(parse(s))) diffs.push(s);
}
console.log(`${total - diffs.length}/${total} match`);
diffs.sort((a, b) => a.length - b.length);
const seen = new Set<string>();
for (const s of diffs) {
  const a = Object.keys(old(s)), b = Object.keys(parse(s));
  const shape = a.filter((k) => !b.includes(k)).concat("|", b.filter((k) => !a.includes(k))).join().replace(/\w+/g, "w");
  if (seen.has(shape)) continue;
  seen.add(shape);
  if (seen.size <= 25) console.log(JSON.stringify(s), "old", JSON.stringify(old(s)), "new", JSON.stringify(parse(s)));
}
