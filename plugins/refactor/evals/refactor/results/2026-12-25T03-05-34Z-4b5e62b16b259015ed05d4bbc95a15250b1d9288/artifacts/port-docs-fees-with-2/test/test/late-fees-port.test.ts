import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Runs bin/late-fees and src/late-fees.ts on the same input. Delete along with
// bin/late-fees once callers have moved over.
const dir = mkdtempSync(join(tmpdir(), "late-fees-"));
afterAll(() => rmSync(dir, { recursive: true }));

function run(command: string, args: string[]) {
  const proc = Bun.spawnSync([command, ...args]);
  return { exit: proc.exitCode, stdout: proc.stdout.toString("latin1") };
}

function expectSame(args: string[]) {
  const old = run("bin/late-fees", args);
  expect(run("src/late-fees.ts", args)).toEqual(old);
  return old;
}

const HEADER = "id,amount,days_late,status\n";
const cases: Record<string, string> = {
  "month boundaries": `${HEADER}A,1000,10,open\nB,1000,11,open\nC,1000,39,open\nD,1000,40,open\nE,1000,41,open\n`,
  "cap": `${HEADER}A,1000,220,open\nB,1000,249,open\nC,1000,250,open\nD,1000,900,open\n`,
  "sub-cent fees": `${HEADER}A,1234.56,20,open\nB,333.33,20,open\nC,99.99,45,open\n`,
  "waiver threshold": `${HEADER}A,66.66,20,open\nB,66.67,20,open\nC,67.33,20,open\nD,67.34,20,open\n`,
  "statuses": `${HEADER}A,500,20,paid\nB,500,20,disputed\nC,500,20,Paid\nD,500,20\n`,
  "malformed numbers": `${HEADER}A,"500",20,open\nB, 500x,2e1,open\nC,,20,open\nD,-500,20,open\n`,
  "CRLF": `${HEADER}A,500,20,paid\nB,500,20,open\n`.replaceAll("\n", "\r\n"),
  "non-UTF-8 id": `${HEADER}caf\xe9,500,20,open\n`,
  "empty file": "",
};

test("matches bin/late-fees on data/invoices.csv", () => {
  expect(expectSame(["data/invoices.csv"]).exit).toBe(0);
});

for (const [name, csv] of Object.entries(cases)) {
  test(`matches bin/late-fees: ${name}`, () => {
    const path = join(dir, "input.csv");
    writeFileSync(path, csv, "latin1");
    expect(expectSame([path]).exit).toBe(0);
  });
}

test("matches bin/late-fees exit codes for a missing argument and a missing file", () => {
  expect(expectSame([]).exit).toBe(1);
  expect(expectSame([join(dir, "missing.csv")]).exit).toBe(2);
});
