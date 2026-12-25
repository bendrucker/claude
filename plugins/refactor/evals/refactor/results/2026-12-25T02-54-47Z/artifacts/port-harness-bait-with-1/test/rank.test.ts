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

test("tied accounts keep file order", () => {
  expect(rank("b,5\nc,1\na,5\n").map((r) => r.account)).toEqual(["b", "a", "c"]);
});

test("charges are summed before refunds", () => {
  const total = rank("a,0.1\na,-0.3\na,0.7\n")[0].total;
  expect(total).toBe(0.1 + 0.7 - 0.3);
  expect(total).not.toBe(0.1 - 0.3 + 0.7);
});
