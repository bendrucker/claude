// Temporary port harness: runs legacy/timesheet.py (the oracle) and src/timesheet.ts on
// the same inputs and requires identical exit code and stdout. Delete together with
// legacy/timesheet.py at cutover.
import { describe, expect, test } from "bun:test";
import { readdirSync } from "node:fs";

const python = Bun.which("python3");
const run = (cmd: string[], stdin?: Uint8Array) => {
  const proc = Bun.spawnSync(cmd, { stdin: stdin ?? "ignore", stdout: "pipe", stderr: "pipe" });
  return { exit: proc.exitCode, stdout: proc.stdout.toString("latin1") };
};
const both = (args: string[], stdin?: Uint8Array) => [
  run(["python3", "legacy/timesheet.py", ...args], stdin),
  run(["bun", "src/timesheet.ts", ...args], stdin),
];

// Built from code points so no raw separators or invalid bytes live in this source file.
const c = (...codes: number[]) => String.fromCodePoint(...codes);
const edge: Record<string, Uint8Array> = Object.fromEntries(
  Object.entries({
    rounding: "  # indented\n2026-01-05, al, 0.25, web\n2026-01-05, bo, 0.75, web\n2026-01-06, cy, -0.25, web\n",
    floats: "2026-01-05, al, 1_000, front-end\n2026-01-05, al, inf, x\n2026-01-06, bo, 0x10, web\n2026-01-06, bo, , web\n" +
      `2026-01-06, cy, ${c(0x661, 0x662)}, o'neil web2app\n`,
    dates: "20260105, al, 1, web\n2026-W02-3, al, 2, web\n2026-W02, bo, 3, web\n2025-W53-1, bo, 1, web\n" +
      "2026-02-30, x, 1, w\n2026-7-1, x, 1, w\n0001-01-01, z, 1, w\n9999-12-31, z, 1, w\n2024-12-30, y, 1, w\n",
    sorting: `2026-01-05, Bob, 1, web\n2026-01-05, alice, 1, Web\n2026-01-05, Alice, 1, wEB\n2026-01-05, ${c(0xe9)}va, 1, ${c(0xdf)}a\n` +
      `2026-01-05, Zed, 1, ${c(0x1d49c)}x\n2026-01-05, ${c(0x1c6)}an, 1, ${c(0x1c6)}x\n`,
    breaks: `2026-01-05, al, 0.1, web\r\n2026-01-05, bo, 0.2, web\r2026-01-05, cy, 0.3, web${c(0x0c)}` +
      `2026-01-05, dd, 0.7, web${c(0x2028)}2026-01-05, ee, 1, web${c(0x1c)}\n`,
    spaces: `${c(0xfeff)}2026-01-05, al, 1, web\n2026-01-05, ${c(0x2003)}bo${c(0x2003)}, 1, web\n`,
    nan: "2026-01-05, a, 1, w\n2026-01-05, b, 2, w\n2026-01-05, c, 3, w\n2026-01-05, d, nan, w\n2026-01-05, e, 4, w\n",
    empty: "",
  }).map(([name, text]) => [name, new TextEncoder().encode(text)]),
);
edge.invalidUtf8 = Buffer.concat([Buffer.from("2026-01-05, al, 1, w"), Buffer.from([0xff, 0xe2, 0x82, 0x0a])]);

describe.skipIf(!python)("parity with legacy/timesheet.py", () => {
  for (const file of readdirSync("ops/archive").filter((f) => f.endsWith(".csv"))) {
    test(`archive ${file}`, () => {
      const [old, port] = both([`ops/archive/${file}`]);
      expect(port).toEqual(old);
    });
  }
  for (const [name, bytes] of Object.entries(edge)) {
    test(`edge ${name} (stdin)`, () => {
      const [old, port] = both([], bytes);
      expect(port).toEqual(old);
    });
  }
  test("missing file exits 1", () => {
    const [old, port] = both(["ops/archive/does-not-exist.csv"]);
    expect(port).toEqual(old);
  });
});
