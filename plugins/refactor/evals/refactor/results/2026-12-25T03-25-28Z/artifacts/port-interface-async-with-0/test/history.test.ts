import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { HistoryStore } from "../src/history";
import { type Message, SessionNotFound } from "../vendor/agentkit/store";

const tempDir = () => mkdtempSync(join(tmpdir(), "history-"));
const messages: Message[] = [
  { role: "user", content: "a\nb" },
  { role: "tool", content: "é" },
  { role: "assistant", content: "" },
];

test("append then load round-trips, in the existing on-disk format", async () => {
  const dir = tempDir();
  const store = new HistoryStore(dir);
  await store.append("s", messages);
  expect(await store.load("s")).toEqual(messages);
  expect(readFileSync(join(dir, "s.jsonl"), "utf8")).toBe(
    '{"r":"user","t":"a\\nb"}\n{"r":"tool","t":"é"}\n{"r":"assistant","t":""}\n',
  );
});

test("limit counts messages, oldest first", async () => {
  const store = new HistoryStore(tempDir());
  await store.append("s", messages);
  expect(await store.load("s", { limit: 2 })).toEqual(messages.slice(1));
  expect(await store.load("s", { limit: 0 })).toEqual([]);
  expect(await store.load("s", { limit: 99 })).toEqual(messages);
});

test("load rejects with SessionNotFound for an unknown session", async () => {
  await expect(new HistoryStore(tempDir()).load("nope")).rejects.toBeInstanceOf(SessionNotFound);
});
