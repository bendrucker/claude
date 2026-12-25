import { expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("counts archived and current lines together", () => {
  const dir = mkdtempSync(join(tmpdir(), "rollup-"));
  try {
    writeFileSync(
      join(dir, "day.jsonl"),
      [
        '{"ts":1776716570000,"route":"/a","status":"500","ms":1}',
        '{"ts":"2026-04-20T10:00:00.000Z","route":"/a","status":200,"ms":1}',
        '{"ts":1776702574000,"status":"200","ms":1}',
        "",
      ].join("\n"),
    );
    const run = Bun.spawnSync([join(import.meta.dir, "../bin/rollup"), dir]);
    expect(run.exitCode).toBe(0);
    expect(run.stdout.toString()).toBe(
      "2026-04-20 (none) 1 req 0.00% err\n2026-04-20 /a 2 req 50.00% err\n",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
