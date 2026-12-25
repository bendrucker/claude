import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { HistoryStore } from "../src/history";
import { SessionNotFound } from "../vendor/agentkit/store";

test("load reads existing session files", async () => {
  expect(await new HistoryStore().load("short")).toEqual([
    { role: "user", content: "hi" },
    { role: "assistant", content: "hello" },
  ]);
});

test("load limit counts messages, most recent, oldest first", async () => {
  const store = new HistoryStore();
  expect((await store.load("demo", { limit: 2 })).map((m) => m.content)).toEqual(["search result 5", "answer 5"]);
  expect(await store.load("demo", { limit: 0 })).toEqual([]);
  expect(await store.load("demo", { limit: 99 })).toHaveLength(15);
});

test("load throws SessionNotFound for an unknown session", async () => {
  await expect(new HistoryStore().load("no-such-session")).rejects.toBeInstanceOf(SessionNotFound);
});

test("append writes the existing on-disk format", async () => {
  const dir = mkdtempSync(join(tmpdir(), "history-"));
  await new HistoryStore(dir).append("s", [
    { role: "user", content: "a\nb" },
    { role: "assistant", content: "c" },
  ]);
  expect(readFileSync(join(dir, "s.jsonl"), "utf8")).toBe('{"r":"user","t":"a\\nb"}\n{"r":"assistant","t":"c"}\n');
});
