import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ask } from "../src/chat";
import { HistoryStore, recentTurns } from "../src/history";
import { SessionNotFound } from "../vendor/agentkit/store";

const tempDir = () => mkdtempSync(join(tmpdir(), "history-"));

test("load limits by message, oldest first", async () => {
  const store = new HistoryStore();
  expect(await store.load("demo", { limit: 2 })).toEqual([
    { role: "tool", content: "search result 5" },
    { role: "assistant", content: "answer 5" },
  ]);
  expect(await store.load("demo", { limit: 0 })).toEqual([]);
  expect(await store.load("demo", { limit: 100 })).toHaveLength(15);
  expect(await store.load("demo")).toHaveLength(15);
});

test("load rejects for an unknown session", async () => {
  await expect(new HistoryStore(tempDir()).load("nope")).rejects.toBeInstanceOf(SessionNotFound);
});

test("recentTurns counts turns, however many messages each has", async () => {
  const store = new HistoryStore();
  expect(await recentTurns(store, "demo", 3)).toHaveLength(9);
  expect((await recentTurns(store, "ragged", 2)).map((m) => m.content)).toEqual([
    "cheapest?",
    "and refundable?",
    "fare rules",
    "the second one",
  ]);
  expect(await recentTurns(store, "nope", 3)).toEqual([]);
});

test("ask starts a new session and keeps the on-disk format", async () => {
  const dir = tempDir();
  await ask(new HistoryStore(dir), "fresh", "hi", () => "hello");
  expect(readFileSync(join(dir, "fresh.jsonl"), "utf8")).toBe('{"r":"user","t":"hi"}\n{"r":"assistant","t":"hello"}\n');
});
