// Seeded random lines, old parser against new.
import { parse as old } from "./env.old";
import { parse as next } from "../../src/env";
let seed = 1;
const rand = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
const atoms = ["A", "B", "C", "=", "=", "=", " ", "\t", '"', "'", "`", "#", "\\", "n", "$", "{", "}", "${A}", "export ", "\n", "\r\n", "\r", ".", "-", "/", ":", "é", "﻿", " ", "\f"];
const show = (o: object) => JSON.stringify(Object.entries(o).filter(([k]) => !process.env.NAMES || /^[A-Za-z_]\w*$/.test(k)).sort());
const found = new Map<string, number>();
const total = 200_000;
let diff = 0;
for (let i = 0; i < total; i++) {
  const text = Array.from({ length: 1 + rand(14) }, () => atoms[rand(atoms.length)]).join("");
  if (show(old(text)) === show(next(text))) continue;
  diff++;
  // keep the shortest examples
  found.set(text, text.length);
}
console.log(`${total - diff}/${total} match`);
for (const [t] of [...found].sort((a, b) => a[1] - b[1]).slice(0, 25)) console.log(JSON.stringify(t), "old", show(old(t)), "new", show(next(t)));
