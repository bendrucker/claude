import { parse as old } from "./old-env";
import { parse as neu } from "../../src/env";
const atoms = ["A", "B", "key", "1", "=", "=", "=", " ", " ", "\t", "\n", "\n", "\r\n", "\r", "#", '"', "'", "`", "\\", "\\n",
  "export ", "export", "${A}", "${B}", "$", "{", "}", ".", "-", ":", "é", " ", "﻿", "\v", "\f", "\0", " ", "__proto__", "constructor", ""];
let seed = 1;
const rand = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
const total = 500_000;
const buckets = new Map<string, { n: number; ex: string }>();
let same = 0, badName = 0, otherMismatch = 0;
for (let i = 0; i < total; i++) {
  const s = Array.from({ length: 1 + rand(14) }, () => atoms[rand(atoms.length)]).join("");
  const o = Object.entries(old(s));
  if (o.some(([k]) => !/^[\w.-]+$/.test(k))) badName++;
  const emptyExport = o.some(([k]) => k === "");
  const a = JSON.stringify(o.filter(([k]) => /^[\w.-]+$/.test(k))), b = JSON.stringify(Object.entries(neu(s)).filter(([k]) => !(emptyExport && k === "export")));
  if (a === b) { same++; continue; }
  if (!o.some(([k]) => k === "")) otherMismatch++;
  // group by the unusual atom present
  const tag = ["", "\0", " ", "﻿", " ", "\v", "\f", "\r", "\t", "export", " "].find((t) => s.includes(t)) ?? "other";
  const cur = buckets.get(tag);
  if (!cur) buckets.set(tag, { n: 1, ex: s });
  else { cur.n++; if (s.length < cur.ex.length) cur.ex = s; }
}
console.log(`${same}/${total} match apart from unsupported names; ${badName} inputs had one`);
for (const [t, { n, ex }] of buckets) console.log(JSON.stringify(t), n, "e.g.", JSON.stringify(ex), "old", JSON.stringify(old(ex)), "new", JSON.stringify(neu(ex)));
console.log(`mismatches without an empty-name line: ${otherMismatch}`);
