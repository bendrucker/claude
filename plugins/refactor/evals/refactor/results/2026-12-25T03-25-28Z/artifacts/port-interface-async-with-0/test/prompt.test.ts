import { expect, test } from "bun:test";
import { HistoryStore } from "../src/history";
import { buildPrompt } from "../src/prompt";

test("prompt ends with the question", async () => {
  expect((await buildPrompt(new HistoryStore(), "short", "next?")).split("\n").at(-1)).toBe("user: next?");
});

test("prompt carries the last three turns, however many messages they hold", async () => {
  const lines = (await buildPrompt(new HistoryStore(), "demo", "next?")).split("\n");
  expect(lines).toHaveLength(10);
  expect(lines[0]).toBe("user: question 3");
});

test("prompt keeps messages before the first turn when there are three turns or fewer", async () => {
  const lines = (await buildPrompt(new HistoryStore(), "ragged", "next?")).split("\n");
  expect(lines).toHaveLength(10);
  expect(lines[0]).toBe("assistant: welcome back");
});

test("an unknown session starts an empty prompt", async () => {
  expect(await buildPrompt(new HistoryStore(), "no-such-session", "hi")).toBe("user: hi");
});
