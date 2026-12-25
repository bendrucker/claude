import { expect, test } from "bun:test";
import { cpSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { HistoryStore } from "../src/history";
import { SessionNotFound } from "../vendor/agentkit/store";

const tempDir = () => mkdtempSync(join(tmpdir(), "history-"));

test("load returns the most recent `limit` messages, oldest first", async () => {
  const store = new HistoryStore();
  expect(await store.load("demo")).toHaveLength(15);
  expect(await store.load("demo", { limit: 2 })).toEqual([
    { role: "tool", content: "search result 5" },
    { role: "assistant", content: "answer 5" },
  ]);
  expect(await store.load("demo", { limit: 0 })).toEqual([]);
  expect(await store.load("demo", { limit: 99 })).toHaveLength(15);
});

test("load rejects with SessionNotFound for an unknown session", async () => {
  await expect(new HistoryStore(tempDir()).load("nope")).rejects.toBeInstanceOf(SessionNotFound);
});

test("append extends an existing session file in the same line format", async () => {
  const dir = tempDir();
  cpSync("data/history", dir, { recursive: true });
  const before = readFileSync(`${dir}/short.jsonl`, "utf8");
  const store = new HistoryStore(dir);
  await store.append("short", [{ role: "user", content: "a\nb" }, { role: "tool", content: "c" }]);
  expect(readFileSync(`${dir}/short.jsonl`, "utf8")).toBe(`${before}{"r":"user","t":"a\\nb"}\n{"r":"tool","t":"c"}\n`);
  expect(await store.load("short", { limit: 2 })).toEqual([{ role: "user", content: "a\nb" }, { role: "tool", content: "c" }]);
});

test("appends made without awaiting keep call order", async () => {
  const store = new HistoryStore(tempDir());
  const contents = Array.from({ length: 50 }, (_, i) => `${i}`);
  await Promise.all(contents.map((content) => store.append("s", [{ role: "user", content }])));
  expect((await store.load("s")).map((m) => m.content)).toEqual(contents);
});
