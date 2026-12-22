import { expect, test } from "bun:test";
import { HistoryStore } from "../src/history";
import { buildPrompt } from "../src/prompt";

test("prompt ends with the question", async () => {
  expect((await buildPrompt(new HistoryStore(), "short", "next?")).split("\n").at(-1)).toBe("user: next?");
});

test("prompt holds the last three turns", async () => {
  const lines = (await buildPrompt(new HistoryStore(), "demo", "next?")).split("\n");
  expect(lines).toHaveLength(10);
  expect(lines[0]).toBe("user: question 3");
});

test("turns vary in length, and a session of three or fewer keeps messages from before the first", async () => {
  expect(await buildPrompt(new HistoryStore(), "ragged", "next?")).toBe(
    [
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
    ].join("\n"),
  );
});

test("an unknown session starts an empty prompt", async () => {
  expect(await buildPrompt(new HistoryStore(), "no-such-session", "next?")).toBe("user: next?");
});
