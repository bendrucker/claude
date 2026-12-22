import { expect, test } from "bun:test";
import { FileMessageStore } from "../src/message-store";
import { buildPrompt } from "../src/prompt";

test("prompt ends with the question", async () => {
  expect((await buildPrompt(new FileMessageStore(), "short", "next?")).split("\n").at(-1)).toBe("user: next?");
});
