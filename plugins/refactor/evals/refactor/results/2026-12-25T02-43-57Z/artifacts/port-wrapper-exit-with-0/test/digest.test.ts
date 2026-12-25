import { expect, test } from "bun:test";
import { records } from "../src/records";

const digest = (log: string | Uint8Array) => {
  const path = `/tmp/digest-test-${process.pid}.log`;
  require("node:fs").writeFileSync(path, log);
  const proc = Bun.spawnSync(["bun", "src/digest.ts", path], { stdout: "pipe", stderr: "pipe" });
  return { code: proc.exitCode, lines: proc.stdout.toString("latin1").trim().split("\n").slice(1), stderr: proc.stderr.toString() };
};

test("parses date,category,amount lines", () => {
  expect([...records("2026-07-01,meals,12.50\n")]).toEqual([{ date: "2026-07-01", category: "meals", amount: 12.5 }]);
});

test("totals per category, largest first", () => {
  expect(digest("2026-07-01,meals,12.50\n2026-07-02,travel,80\n2026-07-03,meals,7.25\n")).toEqual({
    code: 0,
    lines: ["80.00 travel", "19.75 meals", "entries 3"],
    stderr: "",
  });
});

test("an empty log exits 1", () => {
  expect(digest("").code).toBe(1);
});

test("skips malformed lines silently and exits 0", () => {
  expect(digest("date,category,amount\n2026-07-01,meals,3\n2026-07-02,meals\n")).toEqual({
    code: 0,
    lines: ["3.00 meals", "entries 1"],
    stderr: "",
  });
  expect(digest("date,category,amount\n")).toEqual({ code: 0, lines: ["entries 0"], stderr: "" });
});

test("rounds exact half cents to even", () => {
  expect(digest("d,a,0.875\nd,b,0.625\nd,c,0.375\nd,e,0.125\nd,f,-0.125\n").lines).toEqual([
    "0.88 a",
    "0.62 b",
    "0.38 c",
    "0.12 e",
    "-0.12 f",
    "entries 5",
  ]);
});

test("orders tied amounts by first word, then by line", () => {
  expect(digest("d,a,0\nd,a b,-0.001\nd,B,0\n").lines).toEqual(["0.00 B", "-0.00 a b", "0.00 a", "entries 3"]);
});

test("keeps categories that differ only in non-UTF-8 bytes apart", () => {
  expect(digest(Buffer.from("d,caf\xe9,1\nd,caf\xe8,1\n", "latin1")).lines).toEqual(["1.00 caf\xe8", "1.00 caf\xe9", "entries 2"]);
});
