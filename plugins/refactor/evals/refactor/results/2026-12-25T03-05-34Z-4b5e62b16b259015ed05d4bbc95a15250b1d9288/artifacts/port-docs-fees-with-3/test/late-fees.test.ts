import { expect, test } from "bun:test";

test("charges overdue invoices and prints a total", () => {
  const proc = Bun.spawnSync(["bin/late-fees", "data/invoices.csv"]);
  expect(proc.stdout.toString()).toBe(
    "INV-2001,18.00\nINV-2002,2.40\nINV-2004,110.25\nINV-2006,36.00\ntotal,4,166.65\n",
  );
});
