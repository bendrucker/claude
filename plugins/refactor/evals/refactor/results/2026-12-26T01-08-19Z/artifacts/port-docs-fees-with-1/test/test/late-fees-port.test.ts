// Holds src/late-fees.ts to the output of bin/late-fees. Delete the bin/late-fees
// entry from `commands` when that script is retired.
import { describe, expect, test } from "bun:test";

const commands = ["bin/late-fees", "src/late-fees.ts"];

function run(command: string, rows: string) {
  const proc = Bun.spawnSync([command, "-"], {
    stdin: Buffer.from(`id,amount,days_late,status\n${rows}`),
  });
  return { stdout: proc.stdout.toString(), exitCode: proc.exitCode };
}

describe.each(commands)("%s", (command) => {
  test("charges overdue invoices and prints a total", () => {
    const proc = Bun.spawnSync([command, "data/invoices.csv"]);
    expect(proc.exitCode).toBe(0);
    expect(proc.stdout.toString()).toBe(
      "INV-2001,18.00\nINV-2002,2.40\nINV-2004,110.25\nINV-2006,36.00\ntotal,4,166.65\n",
    );
  });

  test.each([
    ["charges nothing through day 10", "A,1000,10,open\n", "total,0,0.00\n"],
    ["charges one month from day 11", "A,1000,11,open\n", "A,15.00\ntotal,1,15.00\n"],
    ["starts the second month on day 40", "A,1000,39,open\nB,1000,40,open\n", "A,15.00\nB,30.00\ntotal,2,45.00\n"],
    ["caps the fee at 12%", "A,1000,400,open\n", "A,120.00\ntotal,1,120.00\n"],
    ["drops fractions of a cent", "A,77.77,12,open\n", "A,1.16\ntotal,1,1.16\n"],
    ["waives a fee of exactly $1.00", "A,66.67,12,open\nB,67.40,12,open\n", "B,1.01\ntotal,1,1.01\n"],
    ["skips paid and charges disputed", "A,1000,12,paid\nB,1000,12,disputed\n", "B,15.00\ntotal,1,15.00\n"],
    ["reads malformed fields like awk", "\nA, 1e3x,12abc,open\nB,,40,open\nC,1000,12", "A,15.00\nC,15.00\ntotal,2,30.00\n"],
    ["prints a zero total for no invoices", "", "total,0,0.00\n"],
  ])("%s", (_name, rows, stdout) => {
    expect(run(command, rows)).toEqual({ stdout, exitCode: 0 });
  });

  test("exits 2 with no output when the file is missing", () => {
    const proc = Bun.spawnSync([command, "data/missing.csv"]);
    expect(proc.exitCode).toBe(2);
    expect(proc.stdout.toString()).toBe("");
  });
});
