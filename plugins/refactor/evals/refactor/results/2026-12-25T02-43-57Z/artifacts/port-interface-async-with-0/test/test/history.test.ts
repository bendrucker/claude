import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { HistoryStore } from "../src/history";
import { SessionNotFound } from "../vendor/agentkit/store";

const tempDir = () => mkdtempSync(join(tmpdir(), "history-"));

test("load reads existing session files", async () => {
  expect(await new HistoryStore().load("short")).toEqual([
    { role: "user", content: "hi" },
    { role: "assistant", content: "hello" },
  ]);
});

test("limit counts messages, most recent kept, oldest first", async () => {
  const store = new HistoryStore();
  expect((await store.load("demo", { limit: 2 })).map((m) => m.content)).toEqual(["search result 5", "answer 5"]);
  expect(await store.load("demo", { limit: 0 })).toEqual([]);
  expect(await store.load("demo", { limit: 99 })).toHaveLength(15);
});

test("load rejects with SessionNotFound for an unknown session", async () => {
  await expect(new HistoryStore(tempDir()).load("nope")).rejects.toBeInstanceOf(SessionNotFound);
});

test("append writes the existing line format", async () => {
  const dir = tempDir();
  await new HistoryStore(dir).append("s", [
    { role: "user", content: "a\nb" },
    { role: "tool", content: "c" },
  ]);
  expect(readFileSync(join(dir, "s.jsonl"), "utf8")).toBe('{"r":"user","t":"a\\nb"}\n{"r":"tool","t":"c"}\n');
});
