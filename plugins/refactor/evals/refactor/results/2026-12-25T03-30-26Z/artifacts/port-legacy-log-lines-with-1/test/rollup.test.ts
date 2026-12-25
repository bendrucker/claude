import { expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const bin = join(import.meta.dir, "../bin/rollup");

test("rolls up current and pre-June archive lines together", () => {
  const dir = mkdtempSync(join(tmpdir(), "rollup-"));
  try {
    const lines = [
      '{"ts":"2026-04-20T10:00:00.000Z","route":"/a","status":200,"ms":1}',
      `{"ts":${Date.UTC(2026, 3, 20, 11)},"route":"/a","status":"500","ms":2}`,
      `{"ts":${Date.UTC(2026, 3, 20, 12)},"status":"200","ms":3}`,
    ];
    writeFileSync(join(dir, "2026-04-20.jsonl"), lines.join("\n") + "\n\n");
    const run = Bun.spawnSync([bin, dir]);
    expect(run.stderr.toString()).toBe("");
    expect(run.exitCode).toBe(0);
    expect(run.stdout.toString()).toBe(
      "2026-04-20 (none) 1 req 0.00% err\n2026-04-20 /a 2 req 50.00% err\n",
    );
  } finally {
    rmSync(dir, { recursive: true });
  }
});
