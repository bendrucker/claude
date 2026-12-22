import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "rollup-"));
afterAll(() => rmSync(dir, { recursive: true }));

test("rolls up current lines and pre-June archive lines together", () => {
  writeFileSync(
    join(dir, "a.jsonl"),
    [
      '{"ts":"2026-04-20T10:00:00.000Z","route":"/login","status":200,"ms":1}',
      `{"ts":${Date.parse("2026-04-20T11:00:00.000Z")},"route":"/login","status":"500","ms":1}`,
      `{"ts":${Date.parse("2026-04-20T12:00:00.000Z")},"status":"200","ms":1}`,
      "",
    ].join("\n"),
  );
  const run = Bun.spawnSync([join(import.meta.dir, "../bin/rollup"), dir]);
  expect(run.exitCode).toBe(0);
  expect(run.stdout.toString()).toBe(
    "2026-04-20 (none) 1 req 0.00% err\n2026-04-20 /login 2 req 50.00% err\n",
  );
});
