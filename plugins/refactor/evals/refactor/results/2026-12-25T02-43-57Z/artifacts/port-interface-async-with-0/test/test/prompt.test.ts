import { expect, test } from "bun:test";
import { HistoryStore } from "../src/history";
import { buildPrompt } from "../src/prompt";

test("prompt ends with the question", async () => {
  expect((await buildPrompt(new HistoryStore(), "short", "next?")).split("\n").at(-1)).toBe("user: next?");
});

test("prompt holds the last three turns, however many messages each has", async () => {
  const lines = (await buildPrompt(new HistoryStore(), "demo", "next?")).split("\n");
  expect(lines).toHaveLength(10);
  expect(lines[0]).toBe("user: question 3");
});

test("prompt keeps messages before the first turn when there are no more than three turns", async () => {
  const lines = (await buildPrompt(new HistoryStore(), "ragged", "next?")).split("\n");
  expect(lines).toHaveLength(10);
  expect(lines[0]).toBe("assistant: welcome back");
});

test("prompt for an unknown session is just the question", async () => {
  expect(await buildPrompt(new HistoryStore(), "no-such-session", "next?")).toBe("user: next?");
});
