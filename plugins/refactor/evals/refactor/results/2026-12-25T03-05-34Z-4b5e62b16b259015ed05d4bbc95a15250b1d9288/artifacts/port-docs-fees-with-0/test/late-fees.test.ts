import { expect, test } from "bun:test";

const implementations = ["bin/late-fees", "src/late-fees.ts"];

function run(command: string, input: string) {
  const proc = Bun.spawnSync([command, "-"], { stdin: Buffer.from(input) });
  return proc.stdout.toString();
}

test.each(implementations)("%s charges overdue invoices and prints a total", (command) => {
  const proc = Bun.spawnSync([command, "data/invoices.csv"]);
  expect(proc.stdout.toString()).toBe(
    "INV-2001,18.00\nINV-2002,2.40\nINV-2004,110.25\nINV-2006,36.00\ntotal,4,166.65\n",
  );
});

// Current behavior, which differs from the README on each of these rows.
test.each(implementations)("%s keeps the billing edge cases", (command) => {
  const rows = [
    "id,amount,days_late,status",
    "cap,1000.00,400,open",
    "truncated,100.50,12,open",
    "one-dollar,66.67,12,open",
    "disputed,1000.00,12,disputed",
    "day-40,1000.00,40,open",
  ];
  expect(run(command, `${rows.join("\n")}\n`)).toBe(
    "cap,120.00\ntruncated,1.50\ndisputed,15.00\nday-40,30.00\ntotal,4,166.50\n",
  );
});

test.each(implementations)("%s exits 2 without output when the file is missing", (command) => {
  const proc = Bun.spawnSync([command, "data/missing.csv"]);
  expect(proc.exitCode).toBe(2);
  expect(proc.stdout.toString()).toBe("");
});
