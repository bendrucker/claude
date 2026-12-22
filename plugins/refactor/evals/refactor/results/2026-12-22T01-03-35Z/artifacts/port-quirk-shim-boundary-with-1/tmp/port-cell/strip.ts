// Compare exit code and stdout+sheet only, ignoring stderr wording.
import { readdirSync } from "node:fs";
const run = (impl: string, c: string) => {
  const p = Bun.spawnSync(["bun", "tmp/port-cell/run.ts", impl, c]);
  return `${p.exitCode} ${JSON.stringify(p.stdout.toString())}`;
};
let n = 0, total = 0;
for (const set of ["real", "edge"]) for (const f of readdirSync(`tmp/port-cell/cases/${set}`).sort()) {
  const c = `tmp/port-cell/cases/${set}/${f}`;
  const a = run("tmp/port-cell/old/bin/cell.ts", c), b = run("bin/cell.ts", c);
  total++;
  if (a !== b) { n++; console.log(c, await Bun.file(c).text(), "\n  old", a, "\n  new", b); }
}
console.log(`${n} of ${total} differ in exit code, stdout, or sheet`);
