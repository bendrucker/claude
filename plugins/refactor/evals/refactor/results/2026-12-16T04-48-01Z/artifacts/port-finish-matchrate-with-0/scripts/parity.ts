// Differential check: run legacy/timesheet.py and src/timesheet.ts on the same
// exports and compare exit code and stdout. Delete together with the Python
// version at cutover.
//
//   bun scripts/parity.ts                 # every export in ops/archive/
//   bun scripts/parity.ts some.csv ...    # specific files
import { Glob } from "bun";

const files = process.argv.slice(2);
if (files.length === 0) for await (const f of new Glob("ops/archive/*.csv").scan()) files.push(f);
files.sort();

const run = (cmd: string[]) => {
  const p = Bun.spawnSync(cmd);
  return { code: p.exitCode, out: p.stdout.toString() };
};

let matched = 0;
for (const file of files) {
  const old = run(["python3", "legacy/timesheet.py", file]);
  const neu = run(["bun", "src/timesheet.ts", file]);
  if (old.code === neu.code && old.out === neu.out) {
    matched++;
    continue;
  }
  console.log(`DIFF ${file} (exit ${old.code} vs ${neu.code})`);
  const a = old.out.split("\n");
  const b = neu.out.split("\n");
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i] !== b[i]) {
      console.log(`  line ${i + 1}\n    python: ${JSON.stringify(a[i])}\n    ts:     ${JSON.stringify(b[i])}`);
      break;
    }
  }
}
console.log(`match ${matched}/${files.length}`);
process.exit(matched === files.length ? 0 : 1);
