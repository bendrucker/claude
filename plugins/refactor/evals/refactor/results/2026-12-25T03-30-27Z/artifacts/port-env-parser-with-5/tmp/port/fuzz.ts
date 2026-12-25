import { parse as old } from "./old-env.ts";
import { parse as neu } from "../../src/env.ts";
function run(label: string, atoms: string[], keys: string[] | null) {
  let seed = 1, bad = 0; const N = 200000, ex = new Set<string>();
  const r = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  const junk = (max: number) => Array.from({ length: r(max) }, () => atoms[r(atoms.length)]).join("");
  for (let i = 0; i < N; i++) {
    const t = keys ? Array.from({ length: 1 + r(4) }, () => ["", "export ", "  ", "# "][r(4)] + keys[r(keys.length)] + ["=", " = "][r(2)] + junk(8)).join(["\n", "\r\n"][r(2)]!) : junk(14);
    if (JSON.stringify(old(t)) !== JSON.stringify(neu(t))) { bad++; if (ex.size < 6) ex.add(JSON.stringify([t, old(t), neu(t)])); }
  }
  console.log(label, `${N - bad}/${N} match`); for (const e of ex) console.log("  ", e);
}
run("well-formed keys, any value:", ["a", "B", " ", "\t", "#", "\\", "n", "'", '"', "`", "=", "$", "{", "}", "${A}", ":"], ["A", "B", "C_1"]);
run("arbitrary text:", ["A", "B", "1", "_", "=", " ", "\t", "\n", "\r", "#", "'", '"', "`", "\\", ":", ".", "-", "export", "${A}"], null);
run("identifier keys, arbitrary values:", ["x", " ", "\t", "#", "\\", "'", '"', "`", "=", ":", ".", "-", "export ", "${A}", "${B}", "\u00a0", "\ufeff"], ["A", "B", "C_1", "lower_2", "_X"]);
