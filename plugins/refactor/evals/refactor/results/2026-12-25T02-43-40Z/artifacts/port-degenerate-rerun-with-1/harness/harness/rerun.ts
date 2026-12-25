// Reruns every unit's inputs: harness/inputs/<unit>/*.args (one argument per line) through
// legacy/<unit>.sh and src/<unit>.ts, comparing exit code, stdout, and stderr. A unit's run.sh,
// when present, wraps both sides to set up their environment. Prints a count per unit.
import { existsSync, readdirSync, readFileSync } from "node:fs";

const run = (unit: string, cmd: string[]) => {
  const wrapper = `harness/inputs/${unit}/run.sh`;
  const proc = Bun.spawnSync(existsSync(wrapper) ? ["bash", wrapper, ...cmd] : cmd, { stdout: "pipe", stderr: "pipe" });
  return JSON.stringify([proc.exitCode, proc.stdout.toString(), proc.stderr.toString()]);
};
let [total, matched] = [0, 0];
for (const unit of readdirSync("harness/inputs").toSorted()) {
  const inputs = readdirSync(`harness/inputs/${unit}`).filter((f) => f.endsWith(".args")).toSorted();
  let match = 0;
  for (const name of inputs) {
    const args = readFileSync(`harness/inputs/${unit}/${name}`, "utf8").split("\n").filter(Boolean);
    const before = run(unit, ["bash", `legacy/${unit}.sh`, ...args]);
    const after = run(unit, ["bun", `src/${unit}.ts`, ...args]);
    if (before === after) match++;
    else console.log(`DIFF ${unit}/${name}\n  legacy ${before}\n  port   ${after}`);
  }
  console.log(`${unit} ${match}/${inputs.length}`);
  [total, matched] = [total + inputs.length, matched + match];
}
console.log(`MATCH ${matched}/${total}`);
