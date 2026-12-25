// Random files compared old vs new in-process; groups differences by whether the file has a key outside the usual form.
import { parse as before } from "./env.old";
import { parse as after } from "../../src/env";
const atoms = ["A", "B", "_", "1", ".", "-", "=", "=", "=", " ", " ", "\t", "\n", "\n", "\r\n", "\r", "#", "'", '"', "`", "\\", "\\n", "$", "{", "}", "${A}", "export ", "export", "é", "﻿", " "];
const usual = /^\s*(export[ \t]+)?(?!export\s*=)[A-Za-z_][A-Za-z0-9_]*[ \t]*=/;
let seed = 1;
const rand = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
const total = 300000;
let same = 0, usualFiles = 0, usualDiffs = 0;
const examples: string[] = [];
for (let i = 0; i < total; i++) {
  const text = Array.from({ length: 1 + rand(16) }, () => atoms[rand(atoms.length)]).join("");
  const ok = !/\r(?!\n)|\uFEFF/.test(text) && text.split(/\r?\n/).every((l) => !l.includes("=") || l.trim().startsWith("#") || usual.test(l));
  const equal = JSON.stringify(Object.entries(before(text))) === JSON.stringify(Object.entries(after(text)));
  if (equal) same++;
  if (ok) {
    usualFiles++;
    if (!equal) { usualDiffs++; if (examples.length < 8) examples.push(JSON.stringify(text)); }
  }
}
console.log({ total, same, usualFiles, usualDiffs, examples });
