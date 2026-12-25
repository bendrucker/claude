import { expect, test } from "bun:test";
import { HistoryStore } from "../src/history";
import { buildPrompt } from "../src/prompt";

test("prompt ends with the question", async () => {
  expect((await buildPrompt(new HistoryStore(), "short", "next?")).split("\n").at(-1)).toBe("user: next?");
});

test("prompt keeps the last three turns, including tool messages", async () => {
  const lines = (await buildPrompt(new HistoryStore(), "demo", "next?")).split("\n");
  expect(lines[0]).toBe("user: question 3");
  expect(lines).toHaveLength(10);
});

test("an unknown session prompts with only the question", async () => {
  expect(await buildPrompt(new HistoryStore(), "no-such-session", "next?")).toBe("user: next?");
});
