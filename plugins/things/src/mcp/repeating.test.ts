import { describe, expect, test } from "bun:test";
import { isRepeatingInstance, markRepeating } from "./repeating";

// Built from local components so the cases hold in any time zone the suite runs in.
const midnight = new Date(2026, 11, 11, 0, 0, 0).toISOString();
const typed = new Date(2026, 11, 11, 6, 7, 42).toISOString();
const oneSecondPast = new Date(2026, 11, 11, 0, 0, 1).toISOString();

describe("isRepeatingInstance", () => {
  test.each<[string, string, boolean]>([
    ["local midnight", midnight, true],
    ["a typed-in time", typed, false],
    ["one second past midnight", oneSecondPast, false],
    ["an unparseable date", "not-a-date", false],
  ])("%s", (_name, creationDate, expected) => {
    expect(isRepeatingInstance(creationDate)).toBe(expected);
  });
});

describe("markRepeating", () => {
  const instance = { id: "a", creationDate: midnight };
  const oneOff = { id: "b", creationDate: typed };

  test("marks instances in a list under items and keeps its siblings", () => {
    expect(markRepeating({ count: 2, items: [instance, oneOff] })).toEqual({
      count: 2,
      items: [{ ...instance, repeating: true }, oneOff],
    });
  });

  test("marks instances in a bare list", () => {
    expect(markRepeating([instance, oneOff])).toEqual([{ ...instance, repeating: true }, oneOff]);
  });

  test("marks a single todo", () => {
    expect(markRepeating(instance)).toEqual({ ...instance, repeating: true });
  });

  test("passes through a todo with no creation date", () => {
    const error = { error: "Todo not found: x" };
    expect(markRepeating(error)).toBe(error);
  });
});
