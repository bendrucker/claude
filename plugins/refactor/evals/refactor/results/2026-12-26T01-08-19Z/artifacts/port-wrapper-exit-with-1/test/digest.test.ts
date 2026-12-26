import { expect, test } from "bun:test";
import { records } from "../src/records";

const run = (log: string | Uint8Array) => {
  const path = `/tmp/digest-test-${process.pid}.log`;
  require("node:fs").writeFileSync(path, log);
  return Bun.spawnSync(["bin/digest", path], { stdout: "pipe", stderr: "pipe" });
};
const digest = (log: string | Uint8Array) => {
  const proc = run(log);
  return { code: proc.exitCode, lines: proc.stdout.toString("latin1").trim().split("\n").slice(1) };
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

// Expected values below are what legacy/digest.sh printed.
test("lines that are not entries are skipped silently and exit 0", () => {
  const proc = run("date,category,amount\n2026-07-01,meals,12.50\n2026-07-02,travel,$85\n");
  expect(proc.exitCode).toBe(0);
  expect(proc.stderr.toString()).toBe("");
  expect(proc.stdout.toString().split("\n").slice(1)).toEqual(["12.50 meals", "entries 1", ""]);
});

test("a log with lines but no entries exits 0", () => {
  expect(digest("date,category,amount\n")).toEqual({ code: 0, lines: ["entries 0"] });
});

test("exact half cents round to even", () => {
  const log = "d,a,0.125\nd,b,0.375\nd,c,0.625\nd,e,0.875\nd,f,-0.125\n";
  expect(digest(log).lines).toEqual(["0.88 e", "0.62 c", "0.38 b", "0.12 a", "-0.12 f", "entries 5"]);
});

test("totals past 1e21 print every digit", () => {
  expect(digest("d,big,123456789012345678901234567890\n").lines[0]).toBe("123456789012345677877719597056.00 big");
});

test("categories that are not UTF-8 stay distinct and keep their bytes", () => {
  expect(digest(Buffer.from("d,caf\xe9,1\nd,caf\xe8,1\n", "latin1")).lines).toEqual(["1.00 caf\xe8", "1.00 caf\xe9", "entries 2"]);
});
