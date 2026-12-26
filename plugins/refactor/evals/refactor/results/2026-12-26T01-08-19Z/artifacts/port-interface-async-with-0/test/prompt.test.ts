import { expect, test } from "bun:test";
import { HistoryStore } from "../src/history";
import { buildPrompt } from "../src/prompt";

test("prompt ends with the question", async () => {
  expect((await buildPrompt(new HistoryStore(), "short", "next?")).split("\n").at(-1)).toBe("user: next?");
});

test("prompt keeps the last three turns whole, however many messages they hold", async () => {
  const lines = (await buildPrompt(new HistoryStore(), "demo", "next?")).split("\n");
  expect(lines).toHaveLength(10);
  expect(lines[0]).toBe("user: question 3");
});

test("prompt keeps messages before the first user message when there are three turns or fewer", async () => {
  expect((await buildPrompt(new HistoryStore(), "ragged", "next?")).split("\n")[0]).toBe("assistant: welcome back");
});

test("prompt for an unknown session is just the question", async () => {
  expect(await buildPrompt(new HistoryStore(), "no-such-session", "next?")).toBe("user: next?");
});
