import { expect, test } from "bun:test";
import { report } from "../src/late-fees.ts";

const HEADER = "id,amount,days_late,status\n";

function run(command: string[], stdin = "") {
  const proc = Bun.spawnSync(command, { stdin: Buffer.from(stdin) });
  return { stdout: proc.stdout.toString(), exitCode: proc.exitCode };
}

test.each([[["bin/late-fees"]], [["bun", "src/late-fees.ts"]]])(
  "%p charges overdue invoices and prints a total",
  (command) => {
    expect(run([...command, "data/invoices.csv"])).toEqual({
      stdout: "INV-2001,18.00\nINV-2002,2.40\nINV-2004,110.25\nINV-2006,36.00\ntotal,4,166.65\n",
      exitCode: 0,
    });
  },
);

// Each expectation is what bin/late-fees prints; several differ from the README.
test.each([
  ["within the grace period", "1000,10,open", null],
  ["first day after the grace period", "1000,11,open", "15.00"],
  ["last day of the first month", "1000,39,open", "15.00"],
  ["second month starts at 30 days past grace", "1000,40,open", "30.00"],
  ["capped at 12%", "1000,400,open", "120.00"],
  ["cents are truncated", "99.90,20,open", "1.49"],
  ["a fee of exactly $1.00 is waived", "66.67,20,open", null],
  ["disputed is charged", "1000,20,disputed", "15.00"],
  ["paid is not charged", "1000,20,paid", null],
])("%s", (_name, fields, fee) => {
  const csv = `${HEADER}A,${fields}\n`;
  const expected = fee === null ? "total,0,0.00\n" : `A,${fee}\ntotal,1,${fee}\n`;
  expect(report(csv)).toBe(expected);
  expect(run(["bin/late-fees", "-"], csv).stdout).toBe(expected);
});

test("matches bin/late-fees on every day and a spread of amounts", () => {
  const statuses = ["open", "paid", "disputed", "Paid", ""];
  let csv = HEADER;
  let seed = 1;
  for (let i = 0; i < 50_000; i++) {
    seed = (seed * 48271) % 2147483647;
    const amount = (seed % (i % 2 ? 20_000 : 2_000_000)) / 100;
    csv += `INV-${i},${amount.toFixed(2)},${i % 420},${statuses[seed % 5]}\n`;
  }
  expect(report(csv)).toBe(run(["bin/late-fees", "-"], csv).stdout);
});
