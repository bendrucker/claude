import { expect, test } from "bun:test";
import { rank } from "../src/rank";

test("ranks by total, highest first", () => {
  const rows = rank("a,10\nb,30\na,5\n");
  expect(rows.map((r) => [r.rank, r.account, r.total])).toEqual([
    [1, "b", 30],
    [2, "a", 15],
  ]);
});

test("tied accounts keep the order they first appear in the file", () => {
  expect(rank("b,10\na,10\n").map((r) => r.account)).toEqual(["b", "a"]);
  expect(rank("b,-5\na,10\nb,15\n").map((r) => r.account)).toEqual(["b", "a"]);
});

test("refunds are added after all charges", () => {
  // In file order these sum to 216.72000000000003.
  expect(rank("a,42.24\na,-5.37\na,50.89\na,45.26\na,83.7\n")[0].total).toBe(216.71999999999997);
});

test("refunds reduce the total", () => {
  expect(rank("a,10\na,-4\n")[0].total).toBe(6);
});
