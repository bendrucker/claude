import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ask } from "../src/chat";
import { HistoryStore } from "../src/history";
import { SessionNotFound } from "../vendor/agentkit/store";

const tempDir = () => mkdtempSync(join(tmpdir(), "history-"));

test("load returns the most recent `limit` messages, oldest first", async () => {
  const store = new HistoryStore();
  const all = await store.load("demo");
  expect(all).toHaveLength(15);
  expect(await store.load("demo", { limit: 2 })).toEqual([
    { role: "tool", content: "search result 5" },
    { role: "assistant", content: "answer 5" },
  ]);
  expect(await store.load("demo", { limit: 0 })).toEqual([]);
  expect(await store.load("demo", { limit: 100 })).toEqual(all);
});

test("load rejects with SessionNotFound for an unknown session", async () => {
  await expect(new HistoryStore(tempDir()).load("nope")).rejects.toBeInstanceOf(SessionNotFound);
});

test("ask writes the existing session file format", async () => {
  const dir = tempDir();
  await ask(new HistoryStore(dir), "s", "hi", () => "hello");
  expect(readFileSync(join(dir, "s.jsonl"), "utf8")).toBe('{"r":"user","t":"hi"}\n{"r":"assistant","t":"hello"}\n');
});
