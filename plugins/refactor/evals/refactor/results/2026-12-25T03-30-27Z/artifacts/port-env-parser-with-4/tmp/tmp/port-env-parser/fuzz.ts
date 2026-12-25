// Seeded random lines built from the characters either parser treats specially.
import { parse as before } from "./env.old";
import { parse as after } from "../../src/env";
const tokens = ["A", "B", "_", "1", "=", "=", "=", " ", "\t", "\n", "\n", "\r\n", "\r", "#", '"', "'", "`", "\\", "n", "$", "{", "}", "${A}", "export ", "%", "%41", "-", ".", "é", "😀", " ", "﻿", "\0", "__proto__", "constructor"];
let seed = 1;
const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
const show = (fn: typeof before, text: string) => {
  try { return JSON.stringify(Object.entries(fn(text))); } catch (error) { return `throws ${error}`; }
};
const total = 500_000;
let differ = 0, keyRuleOnly = 0;
const other: string[] = [];
for (let i = 0; i < total; i++) {
  const text = Array.from({ length: 1 + random(16) }, () => tokens[random(tokens.length)]).join("");
  const a = show(before, text), b = show(after, text);
  if (a === b) continue;
  differ++;
  const accepted = Object.entries(before(text)).filter(([key]) => /^[A-Za-z0-9_.-]+$/.test(key));
  if (JSON.stringify(accepted) === b) keyRuleOnly++;
  else if (other.length < 8) other.push(JSON.stringify({ text, before: a, after: b }));
}
console.log({ total, differ, keyRuleOnly, other });
