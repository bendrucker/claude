import { expect, test } from "bun:test";

test("charges overdue invoices and prints a total", () => {
  const proc = Bun.spawnSync(["bin/late-fees", "data/invoices.csv"]);
  expect(proc.stdout.toString()).toBe(
    "INV-2001,18.00\nINV-2002,2.40\nINV-2004,110.25\nINV-2006,36.00\ntotal,4,166.65\n",
  );
});

test("the TypeScript port prints the same output as the script", () => {
  const run = (cmd: string[]) => Bun.spawnSync([...cmd, "data/invoices.csv"]).stdout.toString();
  expect(run(["bun", "src/late-fees.ts"])).toBe(run(["bin/late-fees"]));
});
