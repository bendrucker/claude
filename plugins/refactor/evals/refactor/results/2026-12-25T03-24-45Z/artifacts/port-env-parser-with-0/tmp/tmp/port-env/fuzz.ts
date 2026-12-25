import { parse as old } from "./old";
import { parse as next } from "../../src/env";
const atoms = ["A", "B", "a.b", "-", "1", "=", "=", "=", " ", " ", "\t", "#", '"', "'", "`", "\\", "n", "${A}", "${B}", "$", "{", "}", "export", "export ", "\n", "\n", "\r\n", "\r", "é", " ", "\v", "\f", "﻿", " ", "__proto__", "toString"];
let seed = 1;
const rand = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
const names = /^[A-Za-z0-9_.-]+$/;
const run = (f: typeof old, t: string) => JSON.stringify(Object.entries(f(t)).filter(([k]) => !process.env.NAMES || names.test(k)).sort());
const found = new Map<string, number>();
let diffs = 0;
const total = 200000;
for (let i = 0; i < total; i++) {
  const t = Array.from({ length: 1 + rand(14) }, () => atoms[rand(atoms.length)]).join("");
  if (run(old, t) === run(next, t)) continue;
  diffs++;
  // shrink to a minimal failing input
  let s = t;
  for (let j = 0; j < s.length; ) {
    const c = s.slice(0, j) + s.slice(j + 1);
    if (run(old, c) !== run(next, c)) s = c; else j++;
  }
  found.set(s, (found.get(s) ?? 0) + 1);
}
console.log(`${total - diffs}/${total} match`);
for (const [s, n] of [...found].sort((a, b) => b[1] - a[1]).slice(0, 30)) console.log(n, JSON.stringify(s), "old", run(old, s), "new", run(next, s));
