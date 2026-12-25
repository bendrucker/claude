import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Holds src/late-fees.ts to the output of bin/late-fees until the old script is retired.
const dir = mkdtempSync(join(tmpdir(), "late-fees-"));
afterAll(() => rmSync(dir, { recursive: true }));

const HEADER = "id,amount,days_late,status\n";

function run(command: string, path: string) {
  const proc = Bun.spawnSync([command, path]);
  return { exit: proc.exitCode, stdout: proc.stdout.toString("latin1") };
}

function expectSame(path: string) {
  expect(run("src/late-fees.ts", path)).toEqual(run("bin/late-fees", path));
}

const boundaries = [9, 10, 11, 39, 40, 41, 70, 219, 220, 250, 310, 400].flatMap((days) =>
  ["0", "66.66", "66.67", "67.00", "99.99", "333.33", "1234.56", "-500"].flatMap((amount) =>
    ["open", "paid", "disputed"].map((status) => `${status}-${days},${amount},${days},${status}`),
  ),
);

const inputs: Record<string, string> = {
  empty: "",
  "header only": HEADER,
  "no trailing newline": `${HEADER}A,1000,20,open`,
  "CRLF line endings": `${HEADER}A,1000,20,paid\nB,1000,20,open\n`.replaceAll("\n", "\r\n"),
  "malformed rows": `${HEADER}\nA,"1,000",20,open\nB,$500,20,open\nC, 1e3,20 ,open\nD,0x3E8,20,open\nE,1000,20\nF,1000,20, paid\nG,1000,abc,open\n`,
  "non-UTF-8 id": `${HEADER}caf\xe9,1000,20,open\n`,
  "rule boundaries": `${HEADER}${boundaries.join("\n")}\n`,
};

test("matches bin/late-fees on the sample invoices", () => expectSame("data/invoices.csv"));
test("matches bin/late-fees on a missing file", () => expectSame(join(dir, "missing.csv")));
for (const [name, csv] of Object.entries(inputs)) {
  test(`matches bin/late-fees: ${name}`, () => {
    const path = join(dir, "invoices.csv");
    writeFileSync(path, csv, "latin1");
    expectSame(path);
  });
}
