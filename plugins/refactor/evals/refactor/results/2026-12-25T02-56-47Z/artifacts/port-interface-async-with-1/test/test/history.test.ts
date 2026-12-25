import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ask } from "../src/chat";
import { HistoryStore, recentTurns } from "../src/history";
import { SessionNotFound } from "../vendor/agentkit/store";

const tmp = () => mkdtempSync(join(tmpdir(), "history-"));
const contents = (messages: { content: string }[]) => messages.map((m) => m.content);

test("load limit counts messages, oldest first", async () => {
  const store = new HistoryStore();
  expect(contents(await store.load("demo", { limit: 2 }))).toEqual(["search result 5", "answer 5"]);
  expect(await store.load("demo", { limit: 0 })).toEqual([]);
  expect(await store.load("demo", { limit: 99 })).toHaveLength(15);
  expect(await store.load("demo")).toHaveLength(15);
});

test("load rejects for an unknown session, recentTurns treats it as empty", async () => {
  const store = new HistoryStore(tmp());
  await expect(store.load("nope")).rejects.toBeInstanceOf(SessionNotFound);
  expect(await recentTurns(store, "nope", 3)).toEqual([]);
});

test("recentTurns counts user turns, not messages", async () => {
  const store = new HistoryStore();
  expect(contents(await recentTurns(store, "demo", 3))[0]).toBe("question 3");
  expect(contents(await recentTurns(store, "ragged", 2))[0]).toBe("cheapest?");
  // Messages before the first user message are kept when nothing has to be cut.
  expect(contents(await recentTurns(store, "ragged", 3))[0]).toBe("welcome back");
});

test("ask persists in the existing session file format", async () => {
  const dir = tmp();
  await ask(new HistoryStore(dir), "s", "hi", () => "hello");
  expect(readFileSync(join(dir, "s.jsonl"), "utf8")).toBe('{"r":"user","t":"hi"}\n{"r":"assistant","t":"hello"}\n');
});
