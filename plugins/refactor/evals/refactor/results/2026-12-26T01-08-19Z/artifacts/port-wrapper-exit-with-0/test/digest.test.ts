import { expect, test } from "bun:test";
import { records } from "../src/records";

const digest = (log: string | Buffer) => {
  const path = `/tmp/digest-test-${process.pid}.log`;
  require("node:fs").writeFileSync(path, log);
  const proc = Bun.spawnSync(["bun", "src/digest.ts", path], { stdout: "pipe", stderr: "pipe" });
  return { code: proc.exitCode, err: proc.stderr.toString(), lines: proc.stdout.toString().trim().split("\n").slice(1) };
};

test("parses date,category,amount lines", () => {
  expect([...records("2026-07-01,meals,12.50\n")]).toEqual([{ date: "2026-07-01", category: "meals", amount: 12.5 }]);
});

test("totals per category, largest first", () => {
  expect(digest("2026-07-01,meals,12.50\n2026-07-02,travel,80\n2026-07-03,meals,7.25\n")).toEqual({
    code: 0,
    err: "",
    lines: ["80.00 travel", "19.75 meals", "entries 3"],
  });
});

test("an empty log exits 1", () => {
  expect(digest("").code).toBe(1);
});

test("skips malformed lines silently and exits 0", () => {
  expect(digest("date,category,amount\n2026-07-01,meals,12.50\n2026-07-02,travel,$67\n2026-07-03,meals,5,client lunch\n")).toEqual({
    code: 0,
    err: "",
    lines: ["12.50 meals", "entries 1"],
  });
  expect(digest("date,category,amount\n")).toEqual({ code: 0, err: "", lines: ["entries 0"] });
});

test("rounds exact ties to even, like the shell version's printf", () => {
  expect(digest("d,a,0.125\nd,b,0.375\nd,c,0.625\nd,d,0.875\nd,e,-0.125\n").lines).toEqual(["0.88 d", "0.62 c", "0.38 b", "0.12 a", "-0.12 e", "entries 5"]);
});

test("keeps categories that are not UTF-8 distinct", () => {
  expect(digest(Buffer.from("d,caf\xe9,1\nd,caf\xe8,2\n", "latin1")).lines).toHaveLength(3);
});
