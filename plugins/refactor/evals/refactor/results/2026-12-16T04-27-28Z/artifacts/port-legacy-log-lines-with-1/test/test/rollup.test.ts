import { expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rollup } from "../src/rollup";

test("rolls up current and pre-format-change archive lines", () => {
  const dir = mkdtempSync(join(tmpdir(), "rollup-"));
  writeFileSync(
    join(dir, "a.jsonl"),
    [
      '{"ts":"2026-04-20T10:00:00.000Z","route":"/api/items","status":200,"ms":12}',
      '{"ts":1776716570000,"route":"/api/items","status":"500","ms":463}',
      '{"ts":1776716570000,"status":"200","ms":5}',
      "",
    ].join("\n"),
  );
  expect(rollup([dir])).toEqual([
    "2026-04-20 (none) 1 req 0.00% err",
    "2026-04-20 /api/items 2 req 50.00% err",
  ]);
});
