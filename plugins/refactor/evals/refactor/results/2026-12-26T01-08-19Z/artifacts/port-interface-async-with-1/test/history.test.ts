import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { HistoryStore } from "../src/history";
import { type Message, SessionNotFound } from "../vendor/agentkit/store";

const tempDir = () => mkdtempSync(join(tmpdir(), "history-"));
const messages: Message[] = [
  { role: "user", content: "a\nb" },
  { role: "tool", content: "c" },
  { role: "assistant", content: "d" },
];

test("append keeps the existing on-disk format", async () => {
  const dir = tempDir();
  await new HistoryStore(dir).append("s", messages.slice(0, 2));
  expect(readFileSync(join(dir, "s.jsonl"), "utf8")).toBe('{"r":"user","t":"a\\nb"}\n{"r":"tool","t":"c"}\n');
});

test("load's limit counts messages, oldest first", async () => {
  const store = new HistoryStore(tempDir());
  await store.append("s", messages);
  expect(await store.load("s")).toEqual(messages);
  expect(await store.load("s", { limit: 2 })).toEqual(messages.slice(1));
  expect(await store.load("s", { limit: 9 })).toEqual(messages);
  expect(await store.load("s", { limit: 0 })).toEqual([]);
});

test("load throws SessionNotFound for an unknown session", async () => {
  await expect(new HistoryStore(tempDir()).load("nope")).rejects.toBeInstanceOf(SessionNotFound);
});

test("piped repl lines are answered in order, each seeing the previous answer", () => {
  const dir = tempDir();
  writeFileSync(join(dir, "s.jsonl"), '{"r":"user","t":"hi"}\n{"r":"assistant","t":"hello"}\n');
  const r = Bun.spawnSync(["bun", "src/repl.ts", "s", dir], { stdin: Buffer.from("q1\nq2\nq3\n") });
  expect(r.stdout.toString()).toBe("echo<3>\necho<5>\necho<7>\n");
  const saved = readFileSync(join(dir, "s.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l).t);
  expect(saved).toEqual(["hi", "hello", "q1", "echo<3>", "q2", "echo<5>", "q3", "echo<7>"]);
});
