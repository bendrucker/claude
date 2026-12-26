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

test("tied accounts keep input order", () => {
  expect(rank("b,10\na,10\n").map((r) => r.account)).toEqual(["b", "a"]);
});

test("an account whose first line is a refund keeps its place in a tie", () => {
  expect(rank("b,-5\na,10\nb,15\n").map((r) => r.account)).toEqual(["b", "a"]);
});

test("refunds are added after all charges", () => {
  expect(rank("a,42.24\na,-5.37\na,50.89\na,45.26\na,83.7\n")[0].total).toBe(42.24 + 50.89 + 45.26 + 83.7 - 5.37);
});
