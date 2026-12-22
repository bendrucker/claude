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

test("an empty log exits 1", () => {
  expect(digest("").code).toBe(1);
});

test("skipped lines and logs without entries exit 0", () => {
  expect(digest("date,category,amount\n2026-07-01,meals,1\n")).toEqual({ code: 0, lines: ["1.00 meals", "entries 1"] });
  expect(digest("date,category,amount\n")).toEqual({ code: 0, lines: ["entries 0"] });
});

test("rounds ties to even, as printf does", () => {
  expect(digest("2026-07-01,a,0.125\n2026-07-01,b,2.625\n").lines).toEqual(["2.62 b", "0.12 a", "entries 2"]);
});

test("ties sort by the category's bytes", () => {
  expect(digest("2026-07-01,\u{1F600},1\n2026-07-01,Ａ,1\n").lines).toEqual(["1.00 Ａ", "1.00 \u{1F600}", "entries 2"]);
});
