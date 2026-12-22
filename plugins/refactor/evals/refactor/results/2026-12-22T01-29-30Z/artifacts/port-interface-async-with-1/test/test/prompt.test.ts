import { expect, test } from "bun:test";
import { HistoryStore } from "../src/history";
import { buildPrompt } from "../src/prompt";

test("prompt ends with the question", async () => {
  expect((await buildPrompt(new HistoryStore(), "short", "next?")).split("\n").at(-1)).toBe("user: next?");
});

test("prompt drops turns before the last three", async () => {
  expect((await buildPrompt(new HistoryStore(), "demo", "next?")).split("\n")).toEqual([
    ...[3, 4, 5].flatMap((n) => [`user: question ${n}`, `tool: search result ${n}`, `assistant: answer ${n}`]),
    "user: next?",
  ]);
});

test("prompt keeps the whole session when it has three turns or fewer", async () => {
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

test("prompt for a session that hasn't started is just the question", async () => {
  expect(await buildPrompt(new HistoryStore(), "no-such-session", "next?")).toBe("user: next?");
});
