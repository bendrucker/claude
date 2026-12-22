import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { HistoryStore } from "../src/history";
import { SessionNotFound } from "../vendor/agentkit/store";

const tempDir = () => mkdtempSync(join(tmpdir(), "history-"));

test("append keeps the on-disk line format", async () => {
  const dir = tempDir();
  await new HistoryStore(dir).append("s", [
    { role: "user", content: "hi" },
    { role: "assistant", content: "hello" },
  ]);
  expect(readFileSync(join(dir, "s.jsonl"), "utf8")).toBe('{"r":"user","t":"hi"}\n{"r":"assistant","t":"hello"}\n');
});

test("load returns the most recent messages, oldest first", async () => {
  const store = new HistoryStore(tempDir());
  await store.append("s", [
    { role: "user", content: "a" },
    { role: "tool", content: "b" },
    { role: "assistant", content: "c" },
  ]);
  const contents = async (limit?: number) => (await store.load("s", { limit })).map((m) => m.content);
  expect(await contents()).toEqual(["a", "b", "c"]);
  expect(await contents(2)).toEqual(["b", "c"]);
  expect(await contents(9)).toEqual(["a", "b", "c"]);
  expect(await contents(0)).toEqual([]);
});

test("load rejects an unknown session", async () => {
  await expect(new HistoryStore(tempDir()).load("missing")).rejects.toBeInstanceOf(SessionNotFound);
});
