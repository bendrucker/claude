import { expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const bin = join(import.meta.dir, "../bin/rollup");

function rollup(lines: string[]) {
  const dir = mkdtempSync(join(tmpdir(), "rollup-"));
  try {
    writeFileSync(join(dir, "day.jsonl"), lines.join("\n") + "\n");
    const { stdout, exitCode } = Bun.spawnSync([bin, dir]);
    return { out: stdout.toString(), exitCode };
  } finally {
    rmSync(dir, { recursive: true });
  }
}

test("counts requests and 5xx per day and route", () => {
  const { out, exitCode } = rollup([
    '{"ts":"2026-11-02T10:00:00.000Z","route":"/login","status":200,"ms":12}',
    '{"ts":"2026-11-02T11:00:00.000Z","route":"/login","status":503,"ms":12}',
    '{"ts":"2026-11-02T11:00:00.000Z","route":"/api/items","status":404,"ms":12}',
  ]);
  expect(exitCode).toBe(0);
  expect(out).toBe("2026-11-02 /api/items 1 req 0.00% err\n2026-11-02 /login 2 req 50.00% err\n");
});

test("reads the format archived through May 2026", () => {
  const { out, exitCode } = rollup([
    '{"ts":1776716570000,"route":"/static/app.js","status":"500","ms":463}',
    '{"ts":1776702574000,"status":"200","ms":639}',
  ]);
  expect(exitCode).toBe(0);
  expect(out).toBe("2026-04-20 (none) 1 req 0.00% err\n2026-04-20 /static/app.js 1 req 100.00% err\n");
});
