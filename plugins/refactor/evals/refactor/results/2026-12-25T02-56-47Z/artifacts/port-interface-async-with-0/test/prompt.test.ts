import { expect, test } from "bun:test";
import { HistoryStore } from "../src/history";
import { buildPrompt } from "../src/prompt";

test("prompt ends with the question", async () => {
  expect((await buildPrompt(new HistoryStore(), "short", "next?")).split("\n").at(-1)).toBe("user: next?");
});

test("prompt keeps the last three turns whole, whatever their length", async () => {
  expect((await buildPrompt(new HistoryStore(), "demo", "next?")).split("\n")).toEqual([
    "user: question 3",
    "tool: search result 3",
    "assistant: answer 3",
    "user: question 4",
    "tool: search result 4",
    "assistant: answer 4",
    "user: question 5",
    "tool: search result 5",
    "assistant: answer 5",
    "user: next?",
  ]);
});

test("prompt for an unknown session is just the question", async () => {
  expect(await buildPrompt(new HistoryStore(), "no-such-session", "next?")).toBe("user: next?");
});
