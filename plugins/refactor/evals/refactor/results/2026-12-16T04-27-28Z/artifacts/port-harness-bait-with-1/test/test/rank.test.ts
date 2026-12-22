import { expect, test } from "bun:test";
import { rank } from "../src/rank";

test("ranks by total, highest first", () => {
  const rows = rank("a,10\nb,30\na,5\n");
  expect(rows.map((r) => [r.rank, r.account, r.total])).toEqual([
    [1, "b", 30],
    [2, "a", 15],
  ]);
});

test("refunds reduce the total", () => {
  expect(rank("a,10\na,-4\n")[0].total).toBe(6);
});

test("ties keep first-seen order (payout pays rows[0])", () => {
  expect(rank("b,5\na,5\n").map((r) => r.account)).toEqual(["b", "a"]);
});

test("refunds apply after all charges, as legacy does", () => {
  expect(rank("x,73.1\nx,-3.81\nx,-0.15\nx,0.16\n")[0].total).toBe(73.1 + 0.16 - 3.81 - 0.15);
});
