import { expect, test } from "bun:test";
import { lateFees } from "../src/late-fees";

test("charges overdue invoices and prints a total", () => {
  const proc = Bun.spawnSync(["bin/late-fees", "data/invoices.csv"]);
  expect(proc.stdout.toString()).toBe(
    "INV-2001,18.00\nINV-2002,2.40\nINV-2004,110.25\nINV-2006,36.00\ntotal,4,166.65\n",
  );
});

// The port has to match the script, including where the script differs from the README.
test.each([
  ["grace period and month boundaries", "a,1000,10,open\nb,1000,11,open\nc,1000,39,open\nd,1000,40,open\n"],
  ["cap", "a,1000,400,open\n"],
  ["truncated cents", "a,99.99,20,open\n"],
  ["fee of exactly $1.00", "a,66.67,20,open\nb,67.34,20,open\n"],
  ["statuses", "a,1000,20,paid\nb,1000,20,disputed\nc,1000,20, paid\n"],
  ["CRLF line endings", "a,1000,20,paid\r\nb,1000,20,open\r\n"],
  ["malformed fields", "a,$1200,20,open\nb,1e3,20,open\nc\n\nd,1000,abc,open\n"],
  ["header only", ""],
])("src/late-fees.ts matches bin/late-fees: %s", (_name, rows) => {
  const csv = `id,amount,days_late,status\n${rows}`;
  const proc = Bun.spawnSync(["bin/late-fees", "/dev/stdin"], { stdin: Buffer.from(csv) });
  expect(proc.exitCode).toBe(0);
  expect(lateFees(csv)).toBe(proc.stdout.toString());
});

test("src/late-fees.ts prints the same report as bin/late-fees", () => {
  const oldRun = Bun.spawnSync(["bin/late-fees", "data/invoices.csv"]);
  const newRun = Bun.spawnSync(["src/late-fees.ts", "data/invoices.csv"]);
  expect(newRun.stdout.toString()).toBe(oldRun.stdout.toString());
  expect(newRun.exitCode).toBe(oldRun.exitCode);
});
