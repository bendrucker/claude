import { expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("charges overdue invoices and prints a total", () => {
  const proc = Bun.spawnSync(["bin/late-fees", "data/invoices.csv"]);
  expect(proc.stdout.toString()).toBe(
    "INV-2001,18.00\nINV-2002,2.40\nINV-2004,110.25\nINV-2006,36.00\ntotal,4,166.65\n",
  );
});

test("the TypeScript port matches bin/late-fees byte for byte", () => {
  const dir = mkdtempSync(join(tmpdir(), "late-fees-"));
  const edges = join(dir, "edges.csv");
  // Waiver and cap boundaries, truncation, statuses, odd numbers, CRLF, non-ASCII.
  writeFileSync(
    edges,
    "id,amount,days_late,status\na,66.66,11,open\nb,66.67,11,open\nc,333.33,11,open\nd,1000,400,open\n" +
      "e,500,50,disputed\nf,500,50,paid\ng,500,50,paid\r\nh, 500abc ,5e1,open\ni,$500,50,open\n\néü,900,50,open",
  );
  try {
    for (const input of ["data/invoices.csv", edges]) {
      const run = (...command: string[]) => {
        const { exitCode, stdout } = Bun.spawnSync([...command, input]);
        return { exitCode, stdout };
      };
      expect(run("bun", "src/late-fees.ts")).toEqual(run("bin/late-fees"));
    }
  } finally {
    rmSync(dir, { recursive: true });
  }
});
