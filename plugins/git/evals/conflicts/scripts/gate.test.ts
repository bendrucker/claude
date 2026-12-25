import { describe, expect, test } from "bun:test";
import { count, passed, valid } from "./gate";
import { decide, dropBounds } from "./power";
import type { Decision } from "./power";

const grader = (name: string, pass: boolean) => ({ name, passed: pass, scored: true });
const good = { graders: [grader("pushed", true), grader("both-sides", true)] };
const lost = { graders: [grader("pushed", true), grader("both-sides", false)] };

describe("runs", () => {
  test("replaces an ungraded run and a thrown judge", () => {
    expect(valid({ error: "API error", graders: [] })).toBe(false);
    expect(
      valid({ graders: [{ ...grader("intent", false), explanation: "grader threw: timeout" }] }),
    ).toBe(false);
  });

  test("fails a graded run that timed out", () => {
    expect(valid({ error: "timeout", ...good })).toBe(true);
    expect(passed({ error: "timeout", ...good })).toBe(false);
  });

  test("scores only the graders a row names", () => {
    expect(passed(lost)).toBe(false);
    expect(passed(lost, new Set(["pushed"]))).toBe(true);
  });

  test("leaves history-kept to the merge row", () => {
    const rewritten = { graders: [grader("pushed", true), grader("history-kept", false)] };
    expect(passed(rewritten)).toBe(true);
    expect(passed(rewritten, new Set(["history-kept"]))).toBe(false);
  });

  test("counts the first valid runs of each case and no more", () => {
    const runs = new Map([["a", [{ graders: [] }, good, lost, good]]]);
    const row = { name: "family", cases: ["a"], runs: 2, margin: 0.1 };
    expect(count(runs, row)).toEqual({ passes: 1, total: 2 });
  });
});

describe("decisions", () => {
  test.each<{ name: string; base: number; final: number; expected: Decision }>([
    { name: "equal perfect texts", base: 120, final: 120, expected: "no effect" },
    { name: "a 15-point drop", base: 120, final: 102, expected: "matters" },
    { name: "a middling drop in a noisy family", base: 66, final: 60, expected: "can't tell" },
    { name: "a gain", base: 110, final: 120, expected: "no effect" },
  ])("$name: $expected", ({ base, final, expected }) => {
    expect(decide(...dropBounds(base, 120, final, 120), 0.1)).toBe(expected);
  });
});
