import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { summarize } from "../src/summary";

const root = join(import.meta.dir, "..");

function run(...dirs: string[]) {
  const { stdout, exitCode } = Bun.spawnSync([join(root, "bin/summary"), ...dirs], { cwd: root });
  return { stdout: stdout.toString(), exitCode };
}

test.each([
  ["test/fixtures", "test/fixtures/sample.txt"],
  ["data/archive/2024", "reports/2024.txt"],
  ["data/archive/2025", "reports/2025.txt"],
])("%s matches %s", (dir, expected) => {
  expect(run(dir)).toEqual({ stdout: readFileSync(join(root, expected), "utf8"), exitCode: 0 });
});

test("a missing directory has no entries", () => {
  expect(run("no/such/dir")).toEqual({ stdout: "total             0.00\n", exitCode: 0 });
});

test("string hours count, and blank or missing projects are unassigned", () => {
  const entries = [
    { person: "alice", hours: "1.5 " },
    { person: "alice", project: "", hours: 2 },
    { person: "alice", project: null, hours: "3" },
  ];
  expect(summarize(entries)).toBe("alice\n  unassigned      6.50\ntotal             6.50\n");
});

test.each([
  [0.125, "0.12"],
  [0.375, "0.38"],
  [0.625, "0.62"],
  [1.015, "1.01"],
])("%d hours prints as %s", (hours, printed) => {
  expect(summarize([{ person: "a", project: "b", hours }])).toContain(`${printed}\ntotal`);
});
