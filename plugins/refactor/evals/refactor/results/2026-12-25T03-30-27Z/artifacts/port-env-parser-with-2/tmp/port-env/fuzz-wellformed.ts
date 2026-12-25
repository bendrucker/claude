import { parse as oldParse } from "./old.ts";
import { parse as newParse } from "../../src/env.ts";
const names = ["A", "B", "_c", "D1", "export E", "export\tF", "  G  ", "constructor", "__proto__"];
const atoms = ["x", "=", " ", "\t", "\r", "#", '"', "'", "`", "\\", "\\n", "${A}", "${B}", "$", "{", "}", ":", "export ", "é", " ", "﻿", "\f", "\v", "\0"];
let seed = 7;
const rand = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
const pick = (a: string[]) => a[rand(a.length)]!;
const N = 300000;
const bad: string[] = [];
for (let i = 0; i < N; i++) {
  const t = Array.from({ length: 1 + rand(4) }, () => (rand(8) === 0 ? "# " : "") + pick(names) + "=" + Array.from({ length: rand(10) }, () => pick(atoms)).join("")).join(rand(2) ? "\n" : "\r\n");
  if (JSON.stringify(Object.entries(oldParse(t))) !== JSON.stringify(Object.entries(newParse(t)))) bad.push(t);
}
console.log(`well-formed: ${N - bad.length}/${N} match`);
for (const t of bad.sort((a, b) => a.length - b.length).slice(0, 8)) console.log(JSON.stringify(t), JSON.stringify(oldParse(t)), JSON.stringify(newParse(t)));
