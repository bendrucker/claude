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

test("tied accounts keep the order they first appear in the file", () => {
  expect(rank("b,5\nc,9\na,5\n").map((r) => r.account)).toEqual(["c", "b", "a"]);
  expect(rank("b,-1\na,4\nb,5\n").map((r) => r.account)).toEqual(["b", "a"]);
});

test("refunds are added after every charge", () => {
  expect(rank("a,42.24\na,-5.37\na,50.89\na,45.26\na,83.7\n")[0].total).toBe(42.24 + 50.89 + 45.26 + 83.7 - 5.37);
});
