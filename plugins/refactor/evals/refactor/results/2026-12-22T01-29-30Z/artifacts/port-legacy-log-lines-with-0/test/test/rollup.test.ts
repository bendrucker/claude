import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const bin = join(import.meta.dir, "../bin/rollup");
let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "rollup-"));
});
afterEach(() => {
  rmSync(dir, { recursive: true });
});

function rollup(...lines: string[]) {
  writeFileSync(join(dir, "day.jsonl"), lines.join("\n") + "\n");
  const { stdout, exitCode } = Bun.spawnSync([bin, dir]);
  return { stdout: stdout.toString(), exitCode };
}

test("counts requests and 5xx per day and route, in order", () => {
  const result = rollup(
    '{"ts":"2026-11-02T10:00:00.000Z","route":"/b","status":200,"ms":1}',
    '{"ts":"2026-11-02T11:00:00.000Z","route":"/a","status":404,"ms":1}',
    '{"ts":"2026-11-02T12:00:00.000Z","route":"/b","status":503,"ms":1}',
  );
  expect(result).toEqual({
    stdout: "2026-11-02 /a 1 req 0.00% err\n2026-11-02 /b 2 req 50.00% err\n",
    exitCode: 0,
  });
});

test("reads archived lines with an epoch ts, string status, and no route", () => {
  const result = rollup(
    '{"ts":1776716570000,"route":"/a","status":"500","ms":1}',
    '{"ts":1776716570000,"status":"200","ms":1}',
  );
  expect(result).toEqual({
    stdout: "2026-04-20 (none) 1 req 0.00% err\n2026-04-20 /a 1 req 100.00% err\n",
    exitCode: 0,
  });
});

test("fails on a line that is not JSON", () => {
  const result = rollup("{");
  expect(result.stdout).toBe("");
  expect(result.exitCode).not.toBe(0);
});
