import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const bin = join(import.meta.dir, "../bin/rollup");
let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "rollup-"));
});
afterEach(() => rmSync(dir, { recursive: true }));

function rollup(lines: string[]) {
  writeFileSync(join(dir, "day.jsonl"), lines.join("\n") + "\n");
  const { exitCode, stdout } = Bun.spawnSync([bin, dir]);
  return { exitCode, stdout: stdout.toString() };
}

test("counts requests and 5xx per day and route", () => {
  const { exitCode, stdout } = rollup([
    '{"ts":"2026-11-02T10:00:00.000Z","route":"/b","status":200,"ms":1}',
    '{"ts":"2026-11-02T11:00:00.000Z","route":"/a","status":500,"ms":1}',
    '{"ts":"2026-11-02T12:00:00.000Z","route":"/a","status":404,"ms":1}',
    '{"ts":"2026-11-02T13:00:00.000Z","route":"/a","status":200,"ms":1}',
  ]);
  expect(exitCode).toBe(0);
  expect(stdout).toBe("2026-11-02 /a 3 req 33.33% err\n2026-11-02 /b 1 req 0.00% err\n");
});

test("counts archived lines with epoch ts, string status and no route", () => {
  const { exitCode, stdout } = rollup([
    '{"ts":1776716570000,"route":"/a","status":"500","ms":463}',
    '{"ts":1776702574000,"status":"200","ms":639}',
  ]);
  expect(exitCode).toBe(0);
  expect(stdout).toBe("2026-04-20 (none) 1 req 0.00% err\n2026-04-20 /a 1 req 100.00% err\n");
});

test("fails on a line that is not JSON", () => {
  expect(rollup(["{"]).exitCode).not.toBe(0);
});
