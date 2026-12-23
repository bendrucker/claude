import { expect, test } from "bun:test";
import { Query, summarize } from "./replay";
import type { Sample } from "./replay";

const sample = (arm: string, wall: number, run: number): Sample => ({
  query: "q",
  limits: "vm",
  arm,
  base: arm === "base",
  run,
  wall,
  exit: 0,
  oom: false,
  timeout: false,
});

test("summarize puts the base first and stars only a change past the noise floor", () => {
  const walls = [1, 1.02, 0.98, 1.01, 0.99, 1];
  const samples = [
    ...walls.map((w, i) => sample("small", w * 1.05, i)),
    ...walls.map((w, i) => sample("base", w, i)),
    ...walls.map((w, i) => sample("big", w * 0.5, i)),
  ];
  const rows = summarize(samples, (s) => s.query);
  expect(rows.map((r) => r.arm)).toEqual(["base", "small", "big"]);
  expect(rows.map((r) => r.significant)).toEqual([false, false, true]);
  expect(rows[0]?.floor).toBeCloseTo(0.1);
});

test.each([
  { name: "a dot command alone", sql: ".print x", ok: false },
  { name: "a dot command after a statement", sql: "SELECT 1;\n.print x\nSELECT 2;", ok: false },
  { name: "a dot inside a line", sql: "SELECT s.x\nFROM t s WHERE s.x > 1.5;", ok: true },
  { name: "a shipped query's name", sql: "", query: "usage-timeline", ok: true },
  { name: "a query name that is a path", sql: "", query: "../../snap/x", ok: false },
])("Query parses $name: $ok", ({ sql, query: named, ok }) => {
  const query = { id: "q", name: named, sql, count: 1, sessions: 1, ooms: 0, last: "", covers: [] };
  expect(Query.safeParse(query).success).toBe(ok);
});
