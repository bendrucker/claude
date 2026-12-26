import { expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const bin = join(import.meta.dir, "../bin/rollup");

function rollup(...lines: string[]): string {
  const dir = mkdtempSync(join(tmpdir(), "rollup-"));
  try {
    writeFileSync(join(dir, "day.jsonl"), lines.join("\n") + "\n");
    const { stdout, stderr, exitCode } = Bun.spawnSync([bin, dir]);
    expect(stderr.toString()).toBe("");
    expect(exitCode).toBe(0);
    return stdout.toString();
  } finally {
    rmSync(dir, { recursive: true });
  }
}

test("rolls up proxy lines per day and route", () => {
  expect(
    rollup(
      '{"ts":"2026-11-02T10:00:00.000Z","route":"/b","status":200,"ms":1}',
      '{"ts":"2026-11-02T11:00:00.000Z","route":"/a","status":503,"ms":1}',
      '{"ts":"2026-11-02T12:00:00.000Z","route":"/a","status":200,"ms":1}',
    ),
  ).toBe("2026-11-02 /a 2 req 50.00% err\n2026-11-02 /b 1 req 0.00% err\n");
});

test("counts archived lines with epoch ts, string status, and no route", () => {
  expect(
    rollup(
      '{"ts":1776716570000,"route":"/a","status":"500","ms":463}',
      '{"ts":1776702574000,"status":"200","ms":639}',
    ),
  ).toBe("2026-04-20 (none) 1 req 0.00% err\n2026-04-20 /a 1 req 100.00% err\n");
});
