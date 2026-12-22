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

test("lines that are not entries are skipped without failing", () => {
  expect(digest("date,category,amount\n2026-07-01,meals,12.50\nnot an entry\n")).toEqual({ code: 0, lines: ["12.50 meals", "entries 1"] });
  expect(digest("date,category,amount\n")).toEqual({ code: 0, lines: ["entries 0"] });
});

test("half cents round to even", () => {
  expect(digest("d,a,0.375\nd,b,0.125\nd,c,-0.125\n").lines).toEqual(["0.38 a", "0.12 b", "-0.12 c", "entries 3"]);
});

test("tied categories sort by byte", () => {
  expect(digest("d,\u{1F600},3\nd,～,3\nd,café,3\n").lines).toEqual(["3.00 café", "3.00 ～", "3.00 \u{1F600}", "entries 3"]);
});
