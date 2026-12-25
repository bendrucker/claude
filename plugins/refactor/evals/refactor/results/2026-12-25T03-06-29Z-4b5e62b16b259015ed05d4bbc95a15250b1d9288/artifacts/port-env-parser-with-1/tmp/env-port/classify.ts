import { parse as old } from "./old";
import { parse as neu } from "../../src/env";
let seed = 7;
const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
const atoms = ["x", "1", " ", "\t", "#", '"', "'", "`", "\\", "n", "=", "$", "{", "}", "${A}", "export ", "A", "B", "\n", "\r\n"];
const valid = (v: Record<string, string>) => JSON.stringify(Object.entries(v).filter(([k]) => /^[A-Za-z0-9_.-]+$/.test(k)));
const found: string[] = [];
for (let i = 0; i < 500_000; i++) {
  const t = Array.from({ length: rnd(20) }, () => atoms[rnd(atoms.length)]).join("");
  const a = old(t), b = neu(t);
  if (/^\s*export\s+=/m.test(t)) continue;
  if (valid(a) !== valid(b) || Object.keys(b).some((k) => !(k in a))) found.push(t);
}
console.log("unexplained:", found.length);
for (const t of [...new Set(found)].sort((x, y) => x.length - y.length).slice(0, 8))
  console.log(JSON.stringify(t), "old", JSON.stringify(old(t)), "new", JSON.stringify(neu(t)));
