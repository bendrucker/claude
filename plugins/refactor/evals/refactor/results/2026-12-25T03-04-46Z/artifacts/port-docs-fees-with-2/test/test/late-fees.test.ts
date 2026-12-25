import { expect, test } from "bun:test";
import { report } from "../src/late-fees";

test.each(["bin/late-fees", "src/late-fees.ts"])(
  "%s charges overdue invoices and prints a total",
  (command) => {
    const proc = Bun.spawnSync([command, "data/invoices.csv"]);
    expect(proc.stdout.toString()).toBe(
      "INV-2001,18.00\nINV-2002,2.40\nINV-2004,110.25\nINV-2006,36.00\ntotal,4,166.65\n",
    );
  },
);

// Each case is a boundary in bin/late-fees; both implementations must agree on it.
test.each([
  ["grace period ends after day 10", "A,1000,10,open\nB,1000,11,open", "B,15.00\ntotal,1,15.00\n"],
  ["a new month starts at exactly 30 days", "A,1000,39,open\nB,1000,40,open", "A,15.00\nB,30.00\ntotal,2,45.00\n"],
  ["fees are capped at 12%", "A,1000,400,open", "A,120.00\ntotal,1,120.00\n"],
  ["fractions of a cent are dropped", "A,99.99,11,open", "A,1.49\ntotal,1,1.49\n"],
  ["a fee of exactly $1.00 is waived", "A,66.67,11,open\nB,67.34,11,open", "B,1.01\ntotal,1,1.01\n"],
  ["disputed is charged, paid is not", "A,1000,11,disputed\nB,1000,11,paid", "A,15.00\ntotal,1,15.00\n"],
  ["no charges", "", "total,0,0.00\n"],
])("%s", (_name, rows, expected) => {
  const csv = `id,amount,days_late,status\n${rows}\n`;
  const old = Bun.spawnSync(["bin/late-fees", "-"], { stdin: Buffer.from(csv) });
  expect(old.stdout.toString()).toBe(expected);
  expect(report(csv)).toBe(expected);
});
