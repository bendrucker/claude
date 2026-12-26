import { expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const bin = join(import.meta.dir, "../bin/rollup");

function rollup(files: Record<string, object[]>): string {
  const dir = mkdtempSync(join(tmpdir(), "rollup-"));
  try {
    for (const [name, events] of Object.entries(files)) {
      writeFileSync(join(dir, name), events.map((e) => JSON.stringify(e) + "\n").join(""));
    }
    const run = Bun.spawnSync([bin, dir]);
    expect(run.exitCode).toBe(0);
    return run.stdout.toString();
  } finally {
    rmSync(dir, { recursive: true });
  }
}

test("counts requests and 5xx per day and route", () => {
  const out = rollup({
    "2026-11-02.jsonl": [
      { ts: "2026-11-02T10:00:00.000Z", route: "/b", status: 200, ms: 1 },
      { ts: "2026-11-02T11:00:00.000Z", route: "/a", status: 503, ms: 1 },
      { ts: "2026-11-02T12:00:00.000Z", route: "/a", status: 404, ms: 1 },
    ],
  });
  expect(out).toBe("2026-11-02 /a 2 req 50.00% err\n2026-11-02 /b 1 req 0.00% err\n");
});

test("reads archived lines with epoch ts, string status, and no route", () => {
  const ts = Date.parse("2026-04-20T10:00:00.000Z");
  const out = rollup({
    "2026-04-20.jsonl": [
      { ts, route: "/a", status: "500", ms: 1 },
      { ts, status: "200", ms: 1 },
    ],
  });
  expect(out).toBe("2026-04-20 (none) 1 req 0.00% err\n2026-04-20 /a 1 req 100.00% err\n");
});
