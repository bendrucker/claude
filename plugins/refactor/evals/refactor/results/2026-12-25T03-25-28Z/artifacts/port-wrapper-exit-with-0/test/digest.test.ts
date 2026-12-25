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

test("a header row is skipped without changing the exit status", () => {
  expect(digest("date,category,amount\n2026-07-01,meals,12.50\n")).toEqual({ code: 0, lines: ["12.50 meals", "entries 1"] });
});

test("an exact half cent rounds to the even cent", () => {
  expect(digest("2026-07-01,meals,12.125\n2026-07-01,fuel,7.375\n").lines).toEqual(["12.12 meals", "7.38 fuel", "entries 2"]);
});

test("an empty log exits 1", () => {
  expect(digest("").code).toBe(1);
});
