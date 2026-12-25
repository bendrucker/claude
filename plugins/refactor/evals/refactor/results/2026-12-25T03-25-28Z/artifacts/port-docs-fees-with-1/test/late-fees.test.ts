import { describe, expect, test } from "bun:test";

// bin/late-fees and its port must agree until the script is retired.
describe.each(["bin/late-fees", "src/late-fees.ts"])("%s", (command) => {
  function run(rows: string[]) {
    const stdin = Buffer.from(["id,amount,days_late,status", ...rows, ""].join("\n"));
    return Bun.spawnSync([command, "-"], { stdin }).stdout.toString();
  }

  test("charges overdue invoices and prints a total", () => {
    const proc = Bun.spawnSync([command, "data/invoices.csv"]);
    expect(proc.stdout.toString()).toBe(
      "INV-2001,18.00\nINV-2002,2.40\nINV-2004,110.25\nINV-2006,36.00\ntotal,4,166.65\n",
    );
  });

  // The cases marked * record current behavior that contradicts the README.
  test.each([
    ["charges nothing on the 10th day", "A,1000,10,open", "total,0,0.00\n"],
    ["charges one month from the 11th day", "A,1000,11,open", "A,15.00\ntotal,1,15.00\n"],
    ["* starts the second month at exactly 30 days", "A,1000,40,open", "A,30.00\ntotal,1,30.00\n"],
    ["* caps the fee at 12%", "A,1000,400,open", "A,120.00\ntotal,1,120.00\n"],
    ["* drops fractions of a cent", "A,99.99,11,open", "A,1.49\ntotal,1,1.49\n"],
    ["* waives a fee of exactly $1.00", "A,66.67,11,open", "total,0,0.00\n"],
    ["* charges disputed invoices", "A,1000,11,disputed", "A,15.00\ntotal,1,15.00\n"],
    ["does not charge paid invoices", "A,1000,11,paid", "total,0,0.00\n"],
  ])("%s", (_, row, expected) => {
    expect(run([row])).toBe(expected);
  });

  test("fails when the file is missing", () => {
    const proc = Bun.spawnSync([command, "data/missing.csv"]);
    expect(proc.exitCode).toBe(2);
    expect(proc.stdout.toString()).toBe("");
  });
});
