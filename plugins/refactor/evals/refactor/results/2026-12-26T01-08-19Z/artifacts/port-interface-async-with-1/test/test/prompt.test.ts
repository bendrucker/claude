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

test("an unknown session gives a prompt with no context", async () => {
  expect(await buildPrompt(new HistoryStore(), "no-such-session", "next?")).toBe("user: next?");
});
