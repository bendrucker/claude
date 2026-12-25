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

test("skips a CSV header line and exits 0", () => {
  expect(digest("date,category,amount\n2026-07-01,meals,1\n")).toEqual({ code: 0, lines: ["1.00 meals", "entries 1"] });
});

test("a log with only a header exits 0", () => {
  expect(digest("date,category,amount\n")).toEqual({ code: 0, lines: ["entries 0"] });
});

test("rounds a half cent to even, as awk does", () => {
  expect(digest("d,a,0.125\nd,b,-0.625\nd,c,0.375\n").lines).toEqual(["0.38 c", "0.12 a", "-0.62 b", "entries 3"]);
});

test("an empty log exits 1", () => {
  expect(digest("").code).toBe(1);
});
