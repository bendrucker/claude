// Differential check against the Python oracle over every archived nightly export.
// Delete this file together with legacy/timesheet.py at cutover.
import { describe, expect, test } from "bun:test";
import { readdirSync } from "node:fs";

const python = Bun.which("python3");
const inputs = readdirSync("ops/archive").filter((name) => name.endsWith(".csv")).map((name) => `ops/archive/${name}`);
const run = (cmd: string[]) => {
  const { exitCode, stdout, stderr } = Bun.spawnSync(cmd);
  return { exitCode, stdout: stdout.toString(), stderr: exitCode === 0 ? stderr.toString() : "" };
};

describe.skipIf(!python)("parity with legacy/timesheet.py", () => {
  for (const input of inputs) {
    test(input, () => {
      expect(run(["bun", "src/timesheet.ts", input])).toEqual(run([python!, "legacy/timesheet.py", input]));
    });
  }
});
