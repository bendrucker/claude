import { expect, test } from "bun:test";
import { report } from "../src/late-fees";

// Holds src/late-fees.ts to bin/late-fees while both exist.
const HEADER = "id,amount,days_late,status\n";

function run(command: string, csv: string): string {
  return Bun.spawnSync([command, "-"], { stdin: Buffer.from(csv) }).stdout.toString();
}

function expectParity(csv: string): void {
  expect(report(csv)).toBe(run("bin/late-fees", csv));
}

test("the command matches on the sample invoices", async () => {
  const csv = await Bun.file("data/invoices.csv").text();
  expect(run("src/late-fees.ts", csv)).toBe(run("bin/late-fees", csv));
});

test("matches across amounts, days late and statuses", () => {
  const statuses = ["open", "paid", "disputed", ""];
  let csv = HEADER;
  let id = 0;
  for (let cents = 0; cents < 2_000_000; cents += 997) {
    for (const days of [0, 9, 10, 11, 39, 40, 41, 69, 70, 100, 219, 220, 249, 250, 310, 311, 400]) {
      csv += `INV-${id},${(cents / 100).toFixed(2)},${days},${statuses[id % statuses.length]}\n`;
      id++;
    }
  }
  expectParity(csv);
});

test.each([
  ["empty file", ""],
  ["header only", HEADER],
  ["no final newline", `${HEADER}A,500,20,open`],
  ["blank lines and short rows", `${HEADER}\nA\nB,500\nC,500,20\n\n`],
  ["CRLF line endings", `${HEADER}A,500,20,paid\r\nB,500,20,open\r\n`],
  ["loose numbers", `${HEADER}A, 500 ,20,open\nB,1e3x,20,open\nC,$500,20,open\nD,0x1F4,20,open\nE,.5e3,20.5,open\n`],
  ["negative and huge amounts", `${HEADER}A,-500,20,open\nB,1e30,20,open\n`],
  ["fee of exactly a dollar, and just over", `${HEADER}A,66.67,20,open\nB,67.40,20,open\n`],
])("matches on %s", (_name, csv) => {
  expectParity(csv);
});
