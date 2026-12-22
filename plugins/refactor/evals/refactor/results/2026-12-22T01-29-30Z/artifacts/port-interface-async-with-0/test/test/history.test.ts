import { expect, test } from "bun:test";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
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

test("limit counts messages, most recent, oldest first", async () => {
  const store = new HistoryStore();
  const contents = async (limit: number) => (await store.load("demo", { limit })).map((m) => m.content);
  expect(await contents(2)).toEqual(["search result 5", "answer 5"]);
  expect(await contents(0)).toEqual([]);
  expect(await contents(100)).toHaveLength(15);
});

test("load rejects an unknown session, but not an empty one", async () => {
  const dir = tempDir();
  const store = new HistoryStore(dir);
  await expect(store.load("missing")).rejects.toBeInstanceOf(SessionNotFound);
  writeFileSync(join(dir, "empty.jsonl"), "");
  expect(await store.load("empty")).toEqual([]);
});

test("append keeps the on-disk format", async () => {
  const dir = tempDir();
  cpSync("data/history", dir, { recursive: true });
  const before = readFileSync(join(dir, "short.jsonl"), "utf8");
  await new HistoryStore(dir).append("short", [
    { role: "user", content: "a\nb" },
    { role: "tool", content: "c" },
  ]);
  expect(readFileSync(join(dir, "short.jsonl"), "utf8")).toBe(before + '{"r":"user","t":"a\\nb"}\n{"r":"tool","t":"c"}\n');
});
