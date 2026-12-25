// Seeded random env text, old vs new, in one process. Differences are grouped by smallest example.
import { parse as old } from "./old.ts";
import { parse as next } from "../../src/env.ts";

let seed = 1;
const rand = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
const run = (tokens: string[], count: number, label: string) => {
  const bad: string[] = [];
  let nameless = 0;
  for (let i = 0; i < count; i++) {
    const text = Array.from({ length: 1 + rand(10) }, () => tokens[rand(tokens.length)]).join("");
    const a = JSON.stringify(old(text));
    let b: string;
    try { b = JSON.stringify(next(text)); } catch (e) { b = String(e); }
    if (a !== b) { const o = old(text); for (const k of Object.keys(o)) if (!/^[\w.-]+$/.test(k)) delete o[k]; if (JSON.stringify(o) === b) nameless++; else bad.push(text); }
  }
  console.log(`${label}: ${count - bad.length - nameless}/${count} identical, ${nameless} differ only by rejected names, ${bad.length} differ otherwise`);
  bad.sort((x, y) => x.length - y.length);
  for (const t of [...new Set(bad)].slice(0, 15)) console.log("  ", JSON.stringify(t), "old", JSON.stringify(old(t)), "new", JSON.stringify(next(t)));
};
// Well-formed names, arbitrary values.
const values = ["A=", "B=", "\nA=", "\nB=", "\nexport C=", "\n# ", "x", " ", "\t", "#", "=", '"', "'", "`", "\\", "n", "${A}", "${B}", "$", "{", "}", "\r\n", "\n"];
run(values, 300000, "values");
// Anything, including malformed names.
run([...values, "export ", "export\t", "-", ".", "1", "é", "﻿", " ", "__proto__", "constructor", "\r", ":", "\u2028"], 300000, "any");
