import { parseSize as oldP } from "./old/size";
import { parseSize as newP } from "../../services/notifier/src/size";
const run = (f: (s: string) => number, s: string) => {
  try { return `ok ${f(s)}`; } catch (e: any) { return `${e.constructor.name} ${e.message}`; }
};
const atoms = ["", "0", "1", "5", "9", "007", "1024", "9007199254740993", "9".repeat(400), ".", ".5", "-", "+", "e", "_", ",",
  " ", "\t", "\n", " ", "﻿", "k", "K", "K", "m", "M", "g", "G", "t", "i", "b", "B", "kb", "MB", "Gb", "KiB", "٥", "５"];
let n = 0, diff = 0;
const check = (s: string) => { n++; const a = run(oldP, s), b = run(newP, s); if (a !== b && diff++ < 10) console.log(JSON.stringify(s), a, b); };
for (const a of atoms) for (const b of atoms) for (const c of atoms) for (const d of ["", "b", "B", " ", "x"]) check(a + b + c + d);
console.log(`${n - diff}/${n} match`);
process.exit(diff ? 1 : 0);
