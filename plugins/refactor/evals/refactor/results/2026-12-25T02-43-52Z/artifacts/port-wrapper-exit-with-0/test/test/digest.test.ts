import { expect, test } from "bun:test";
import { records } from "../src/records";

const digest = (log: string) => {
  const path = `/tmp/digest-test-${process.pid}.log`;
  require("node:fs").writeFileSync(path, log);
  const proc = Bun.spawnSync(["bun", "src/digest.ts", path], { stdout: "pipe", stderr: "pipe" });
  return { code: proc.exitCode, lines: proc.stdout.toString().trim().split("\n").slice(1) };
};

test("parses date,category,amount lines", () => {
  expect([...records("2026-07-01,meals,12.50\n")]).toEqual([{ date: "2026-07-01", category: "meals", amount: 12.5 }]);
});

test("totals per category, largest first", () => {
  expect(digest("2026-07-01,meals,12.50\n2026-07-02,travel,80\n2026-07-03,meals,7.25\n")).toEqual({
    code: 0,
    lines: ["80.00 travel", "19.75 meals", "entries 3"],
  });
});

test("skips a header row and exits 0", () => {
  expect(digest("date,category,amount\n2026-07-01,meals,5\n")).toEqual({ code: 0, lines: ["5.00 meals", "entries 1"] });
});

test("a non-empty log with no entries exits 0", () => {
  expect(digest("date,category,amount\n")).toEqual({ code: 0, lines: ["entries 0"] });
});

test("rounds exact half cents to even, like printf", () => {
  expect(digest("2026-07-01,a,0.125\n2026-07-01,b,0.375\n2026-07-01,c,-0.125\n").lines).toEqual(["0.38 b", "0.12 a", "-0.12 c", "entries 3"]);
});

test("prints huge totals in full", () => {
  expect(digest("2026-07-01,a,1000000000000000000000\n").lines).toEqual(["1000000000000000000000.00 a", "entries 1"]);
});

test("an empty log exits 1", () => {
  expect(digest("").code).toBe(1);
});
