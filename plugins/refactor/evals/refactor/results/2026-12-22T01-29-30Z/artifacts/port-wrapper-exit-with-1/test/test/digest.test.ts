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

test("skips malformed lines silently and exits 0", () => {
  const log = "date,category,amount\n2026-07-01,meals,12.50\n2026-07-02,meals,n/a\n";
  expect(digest(log)).toEqual({ code: 0, lines: ["12.50 meals", "entries 1"] });
  expect(digest("date,category,amount\n")).toEqual({ code: 0, lines: ["entries 0"] });
});

test("formats totals like printf %.2f", () => {
  expect(digest("d,a,0.125\nd,b,0.375\nd,c,-0.625\nd,e,1000000000000000000000000\n").lines).toEqual([
    "999999999999999983222784.00 e",
    "0.38 b",
    "0.12 a",
    "-0.62 c",
    "entries 4",
  ]);
});

test("sorts tied categories by byte", () => {
  expect(digest("d,😀,5\nd,ａ,5\nd,é,5\n").lines).toEqual(["5.00 é", "5.00 ａ", "5.00 😀", "entries 3"]);
});
