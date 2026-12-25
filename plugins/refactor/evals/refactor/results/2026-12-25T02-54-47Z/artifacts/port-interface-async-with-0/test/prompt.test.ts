import { expect, test } from "bun:test";
import { HistoryStore } from "../src/history";
import { buildPrompt } from "../src/prompt";

test("prompt ends with the question", async () => {
  expect((await buildPrompt(new HistoryStore(), "short", "next?")).split("\n").at(-1)).toBe("user: next?");
});

test("context is the last three turns, tool messages included", async () => {
  const lines = (await buildPrompt(new HistoryStore(), "demo", "next?")).split("\n");
  expect(lines).toHaveLength(10);
  expect(lines[0]).toBe("user: question 3");
});

test("messages before the first user message are kept when there are at most three turns", async () => {
  const lines = (await buildPrompt(new HistoryStore(), "ragged", "next?")).split("\n");
  expect(lines).toHaveLength(10);
  expect(lines[0]).toBe("assistant: welcome back");
});

test("an unknown session has no context", async () => {
  expect(await buildPrompt(new HistoryStore(), "no-such-session", "next?")).toBe("user: next?");
});

test("other load errors are not treated as an empty session", async () => {
  const store = { append: async () => {}, load: async () => { throw new Error("disk"); } };
  await expect(buildPrompt(store, "demo", "next?")).rejects.toThrow("disk");
});
