import { parse as oldParse } from "./old.ts";
import { parse as newParse } from "../../src/env.ts";
const atoms = ["A", "B", "=", "=", " ", "\t", "\n", "\r\n", "\r", "#", '"', "'", "`", "\\", "n", "$", "{", "}", "${A}", "export", "export ", ":", ".", "-", "é", " ", "﻿", "\f", "\v", "\0"];
let seed = 1;
const rand = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
const found = new Map<string, number>();
let bad = 0, skipped = 0;
const N = 300000;
for (let i = 0; i < N; i++) {
  const t = Array.from({ length: rand(14) }, () => atoms[rand(atoms.length)]).join("");
  if (t.split(/\r?\n/).some((l) => l.includes("=") && !l.trim().startsWith("#") && !/^(export\s+)?[A-Za-z_]\w*$/.test(l.slice(0, l.indexOf("=")).trim()))) { skipped++; continue; }
  const a = JSON.stringify(Object.entries(oldParse(t))), b = JSON.stringify(Object.entries(newParse(t)));
  if (a === b) continue;
  bad++;
  // shrink to a minimal failing input
  let s = t;
  const differs = (x: string) => JSON.stringify(Object.entries(oldParse(x))) !== JSON.stringify(Object.entries(newParse(x)));
  for (let j = 0; j < s.length; ) { const c = s.slice(0, j) + s.slice(j + 1); if (differs(c)) s = c; else j++; }
  found.set(s, (found.get(s) ?? 0) + 1);
}
console.log(`fuzz: ${N - skipped - bad}/${N - skipped} match, ${found.size} minimal differing inputs`);
for (const [s, n] of [...found].sort((x, y) => y[1] - x[1]).slice(0, 25))
  console.log(n, JSON.stringify(s), "old", JSON.stringify(Object.entries(oldParse(s))), "new", JSON.stringify(Object.entries(newParse(s))));
