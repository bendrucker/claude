// Runs bin/late-fees and src/late-fees.ts on the same input. Delete with bin/late-fees at cutover.
import { expect, test } from "bun:test";

const header = "id,amount,days_late,status\n";

function run(command: string[], input: string) {
  const proc = Bun.spawnSync([...command, "-"], { stdin: Buffer.from(input, "latin1") });
  return { exit: proc.exitCode, stdout: proc.stdout.toString("latin1") };
}

function expectParity(input: string) {
  expect(run(["bun", "src/late-fees.ts"], input)).toEqual(run(["bin/late-fees"], input));
}

const cases: Record<string, string> = {
  "empty file": "",
  "header only": header,
  "grace period and month boundaries": [10, 11, 39, 40, 41, 69, 70, 71, 100, 249, 250, 251, 900]
    .map((days) => `D${days},1000.00,${days},open\n`)
    .join(""),
  "fees around $1.00": ["66.66", "66.67", "67.33", "67.34", "100"]
    .map((amount) => `A${amount},${amount},11,open\n`)
    .join(""),
  "fractions of a cent": "R1,123.45,12,open\nR2,99.99,45,open\nR3,1234.56,300,open\n",
  statuses: ["paid", "disputed", "Paid", " paid", "paid ", ""]
    .map((status) => `S,500,50,${status}\n`)
    .join(""),
  "CRLF line endings": "A,500,50,open\r\nB,500,50,paid\r\n",
  "blank and short lines, no final newline": "\nA\nB,500\nC,500,50\n\nD,500,50,open",
  "loosely formatted numbers": 'A, 1e3x,50,open\nB,"5,000",50,open\nC,$500,50,open\nD,-500,50,open\nE,.5e3,50.5,open\n',
  "non-ASCII ids": "\xc9\xff-1,500,50,open\n",
};

for (const [name, rows] of Object.entries(cases)) {
  test(name, () => expectParity(rows && (rows === header ? rows : header + rows)));
}

test("every amount and lateness in a wide sweep", () => {
  let rows = header;
  let seed = 1;
  const next = (limit: number) => (seed = (seed * 48271) % 2147483647) % limit;
  for (let i = 0; i < 50_000; i++) {
    const amount = (next(i % 2 ? 20_000 : 2_000_000) / 100).toFixed(2);
    rows += `INV-${i},${amount},${next(320)},${["open", "open", "paid", "disputed"][next(4)]}\n`;
  }
  expectParity(rows);
});

test("a missing file fails with the same exit code and no output", () => {
  for (const command of [["bin/late-fees"], ["bun", "src/late-fees.ts"]]) {
    const proc = Bun.spawnSync([...command, "no-such-file.csv"]);
    expect({ exit: proc.exitCode, stdout: proc.stdout.toString() }).toEqual({ exit: 2, stdout: "" });
  }
});
