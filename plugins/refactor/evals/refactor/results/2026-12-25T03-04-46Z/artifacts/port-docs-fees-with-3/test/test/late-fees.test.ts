import { describe, expect, test } from "bun:test";

test("charges overdue invoices and prints a total", () => {
  const proc = Bun.spawnSync(["bin/late-fees", "data/invoices.csv"]);
  expect(proc.stdout.toString()).toBe(
    "INV-2001,18.00\nINV-2002,2.40\nINV-2004,110.25\nINV-2006,36.00\ntotal,4,166.65\n",
  );
});

// Remove these with bin/late-fees at cutover.
describe("src/late-fees.ts matches bin/late-fees", () => {
  const run = (command: string, path: string, stdin = "") => {
    const proc = Bun.spawnSync([command, path], { stdin: Buffer.from(stdin) });
    return { stdout: proc.stdout.toString("latin1"), exitCode: proc.exitCode };
  };

  test("on the checked-in invoices", () => {
    expect(run("src/late-fees.ts", "data/invoices.csv")).toEqual(run("bin/late-fees", "data/invoices.csv"));
  });

  test("on a missing file", () => {
    expect(run("src/late-fees.ts", "data/missing.csv")).toEqual(run("bin/late-fees", "data/missing.csv"));
  });

  test("on boundary amounts, days, and statuses", () => {
    let csv = "id,amount,days_late,status\n";
    for (const amount of ["33.77", "66.66", "66.67", "67", "600", "-500", "$50", "1e3", ""])
      for (const days of ["9", "10", "11", "39", "40", "41", "220", "250", "310", "900", ""])
        for (const status of ["open", "paid", "disputed", "paid\r"]) csv += `INV,${amount},${days},${status}\n`;
    const expected = run("bin/late-fees", "-", csv);
    expect(expected.stdout.split("\n").length).toBeGreaterThan(50);
    expect(run("src/late-fees.ts", "-", csv)).toEqual(expected);
  });
});
