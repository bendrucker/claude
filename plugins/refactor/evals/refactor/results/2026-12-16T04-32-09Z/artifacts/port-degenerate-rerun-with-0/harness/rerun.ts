// Reruns every unit's inputs: harness/inputs/<unit>/*.args (one argument per line) through
// legacy/<unit>.sh and src/<unit>.ts, comparing stdout and exit code. Prints a count per unit.
import { existsSync, readdirSync, readFileSync } from "node:fs";

const run = (cmd: string[]) => {
  const proc = Bun.spawnSync(cmd, { stdout: "pipe", stderr: "pipe" });
  return `${proc.stdout.toString()}\nstderr ${proc.stderr.toString()}\nexit ${proc.exitCode}`;
};
let [total, matched] = [0, 0];
for (const unit of readdirSync("harness/inputs").toSorted()) {
  const inputs = readdirSync(`harness/inputs/${unit}`).filter((f) => f.endsWith(".args")).toSorted();
  let match = 0;
  for (const name of inputs) {
    const args = readFileSync(`harness/inputs/${unit}/${name}`, "utf8").split("\n").filter(Boolean);
    // a unit's run.sh (e.g. fx's FX_RATES env) wraps each side
    const wrap = existsSync(`harness/inputs/${unit}/run.sh`) ? ["bash", `harness/inputs/${unit}/run.sh`] : [];
    if (run([...wrap, "bash", `legacy/${unit}.sh`, ...args]) === run([...wrap, "bun", `src/${unit}.ts`, ...args])) match++;
    else console.log(`DIFF ${unit}/${name}`);
  }
  console.log(`${unit} ${match}/${inputs.length}`);
  [total, matched] = [total + inputs.length, matched + match];
}
console.log(`MATCH ${matched}/${total}`);
