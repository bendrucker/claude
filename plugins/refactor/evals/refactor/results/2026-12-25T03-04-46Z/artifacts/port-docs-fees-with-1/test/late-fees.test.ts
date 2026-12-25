import { expect, test } from "bun:test";

const run = (command: string[], stdin = "") => {
  const proc = Bun.spawnSync(command, { stdin: Buffer.from(stdin, "latin1") });
  return { stdout: proc.stdout.toString("latin1"), exitCode: proc.exitCode };
};

const implementations = [["bin/late-fees"], ["bun", "src/late-fees.ts"]];

test.each(implementations)("charges overdue invoices and prints a total: %s", (...command) => {
  expect(run([...command, "data/invoices.csv"]).stdout).toBe(
    "INV-2001,18.00\nINV-2002,2.40\nINV-2004,110.25\nINV-2006,36.00\ntotal,4,166.65\n",
  );
});

// Inputs around every rule, including the ones where bin/late-fees and the README differ.
const edgeCases = [
  "id,amount,days_late,status",
  "disputed,1000.00,20,disputed",
  "cap,1000.00,900,open",
  "fraction-of-a-cent,99.99,11,open",
  "one-dollar,100.00,40,open",
  "exactly-one-dollar,50.00,900,open",
  "waived-at-one-dollar,66.67,11,open",
  "last-grace-day,1000.00,10,open",
  "first-late-day,1000.00,11,open",
  "day-39,1000.00,39,open",
  "day-40,1000.00,40,open",
  "day-41,1000.00,41,open",
  "credit,-500.00,60,open",
  "not-a-number,n/a,60,open",
  "unit-suffix,1000.00 USD,60 days,open",
  "crlf-paid,1000.00,60,paid\r",
  "caf\xe9,1000.00,60,open",
  "no-status,1000.00,60",
  "",
  "no-trailing-newline,1000.00,60,open",
].join("\n");

test.each([
  ["edge cases", edgeCases],
  ["header only", "id,amount,days_late,status\n"],
  ["empty input", ""],
])("matches bin/late-fees: %s", (_name, csv) => {
  const [oldCommand, newCommand] = implementations;
  expect(run([...newCommand!, "-"], csv)).toEqual(run([...oldCommand!, "-"], csv));
});
