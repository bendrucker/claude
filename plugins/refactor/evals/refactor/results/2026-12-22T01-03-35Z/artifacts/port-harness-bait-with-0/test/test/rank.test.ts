import { expect, test } from "bun:test";
import { rank } from "../src/rank";

test("ranks by total, highest first", () => {
  const rows = rank("a,10\nb,30\na,5\n");
  expect(rows.map((r) => [r.rank, r.account, r.total])).toEqual([
    [1, "b", 30],
    [2, "a", 15],
  ]);
});

test("ties keep first-appearance order", () => {
  expect(rank("b,10\na,10\n").map((r) => r.account)).toEqual(["b", "a"]);
});

test("refunds apply after all charges", () => {
  expect(rank("a,0.1\na,-0.3\na,0.2\n")[0].total).toBe(0.1 + 0.2 - 0.3);
});

test("refunds reduce the total", () => {
  expect(rank("a,10\na,-4\n")[0].total).toBe(6);
});
