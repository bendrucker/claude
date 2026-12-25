// Differential test of old.ts against src/env.ts: hand-picked edge cases, then random files.
import { parse as old } from "./old";
import { parse as neu } from "../../src/env";

const run = (f: typeof old, t: string) => JSON.stringify(Object.entries(f(t)));
const edges = [
  "﻿A=1", "A=1\rB=2", "export\tA=1", "export=1", "export A", "export export A=1", "a b=1", "A#B=1", '"A"=1', "'A'=1",
  "A\\B=1", "`A`=1", "A =  x ", " A=1", "A=\"x\" # c", 'A="a"b"', "A=`x`", 'A="x', "A=\"l1\nl2\"", "=v", " = v", "A=",
  "__proto__=1", "constructor=1", "toString=1", "A=${toString}", "# A=1", "  # A=1", "#=1", "export #A=1", "A=1\nA=2", "A='${B}'", "A=\t1\t",
];
const show = (t: string) => `${JSON.stringify(t).padEnd(18)} old=${run(old, t)} new=${run(neu, t)}`;
console.log("edge cases:", edges.length);
for (const t of edges) if (run(old, t) !== run(neu, t)) console.log("  DIFF", show(t));

let seed = 1;
const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
const make = (atoms: string[]) => Array.from({ length: rnd(14) }, () => atoms[rnd(atoms.length)]).join("");
const values = ["x", "y", "1", " ", "\t", "#", '"', "'", "`", "\\", "n", "=", "$", "{", "}", "${A}", "export "];
// Ordinary names on the left of `=`, anything on the right.
const lines = () => Array.from({ length: rnd(6) }, () =>
  ["", "  ", "export ", "# "][rnd(4)] + ["A", "B", "C_1", "a.b"][rnd(4)] + ["=", " = "][rnd(2)] + make(values)).join(["\n", "\r\n"][rnd(2)]);
// Arbitrary junk anywhere.
const junk = () => make([...values, "A", "B", "\n", "\r", "﻿", " "]);
for (const [name, gen] of [["well-formed names", lines], ["arbitrary text", junk]] as const) {
  let diffs = 0, first = "";
  for (let i = 0; i < 200_000; i++) {
    const t = gen();
    if (run(old, t) === run(neu, t)) continue;
    diffs++;
    if (!first || t.length < first.length) first = t;
  }
  console.log(`${name}: 200000 inputs, ${diffs} differ`, diffs ? "\n  shortest " + show(first) : "");
}
