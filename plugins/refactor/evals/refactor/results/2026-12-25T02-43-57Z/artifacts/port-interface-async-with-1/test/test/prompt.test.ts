import { expect, test } from "bun:test";
import { HistoryStore } from "../src/history";
import { buildPrompt } from "../src/prompt";

test("prompt ends with the question", async () => {
  expect((await buildPrompt(new HistoryStore(), "short", "next?")).split("\n").at(-1)).toBe("user: next?");
});

test("prompt carries the last three turns, not the last three messages", async () => {
  const lines = (await buildPrompt(new HistoryStore(), "demo", "next?")).split("\n");
  expect(lines).toHaveLength(10);
  expect(lines[0]).toBe("user: question 3");
});

test("with three turns or fewer, the prompt keeps messages from before the first turn", async () => {
  expect((await buildPrompt(new HistoryStore(), "ragged", "next?")).split("\n")).toEqual([
    "assistant: welcome back",
    "user: find flights",
    "tool: flights page 1",
    "tool: flights page 2",
    "assistant: three options",
    "user: cheapest?",
    "user: and refundable?",
    "tool: fare rules",
    "assistant: the second one",
    "user: next?",
  ]);
});

test("a new session's prompt is just the question", async () => {
  expect(await buildPrompt(new HistoryStore(), "no-such-session", "first?")).toBe("user: first?");
});
