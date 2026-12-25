import { expect, test } from "bun:test";
import { highlight } from "./search/highlight";
import { routePattern } from "./routes/match";
import { tagFilter } from "./filters/tags";
import { snapshot } from "./cache/snapshot";
import { dueDate, parseEstimate } from "./schedule/estimate";

test("highlight", () => expect(highlight("a.b", ".")).toBe("a<mark>.</mark>b"));
test("routes", () => expect(routePattern("/issues/:id").exec("/issues/7")?.[1]).toBe("7"));
test("tags", () => expect(tagFilter(["c++"]).test("go,c++")).toBe(true));
test("snapshot", () => {
  const s = { issues: [], fetchedAt: new Date(0) };
  expect(JSON.stringify(snapshot(s))).toBe(JSON.stringify(s));
});
test("estimate", () => {
  expect(parseEstimate("1sp 2bd 3h")).toBe(12.5);
  expect(dueDate(new Date("2026-11-27T00:00:00Z"), "2bd").toISOString().slice(0, 10)).toBe("2026-12-01");
});
