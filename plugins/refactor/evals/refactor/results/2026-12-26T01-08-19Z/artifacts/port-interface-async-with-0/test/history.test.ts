import { expect, test } from "bun:test";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { HistoryStore } from "../src/history";
import { SessionNotFound } from "../vendor/agentkit/store";

const tmp = () => mkdtempSync(join(tmpdir(), "history-"));

test("load reads existing session files, and limit counts messages", async () => {
  const store = new HistoryStore();
  expect(await store.load("short")).toEqual([
    { role: "user", content: "hi" },
    { role: "assistant", content: "hello" },
  ]);
  expect(await store.load("short", { limit: 1 })).toEqual([{ role: "assistant", content: "hello" }]);
  expect(await store.load("short", { limit: 0 })).toEqual([]);
  expect(await store.load("short", { limit: 99 })).toHaveLength(2);
});

test("load throws SessionNotFound for an unknown session, not for an empty one", async () => {
  const dir = tmp();
  writeFileSync(join(dir, "empty.jsonl"), "");
  const store = new HistoryStore(dir);
  await expect(store.load("missing")).rejects.toBeInstanceOf(SessionNotFound);
  expect(await store.load("empty")).toEqual([]);
});

test("append keeps the on-disk line format", async () => {
  const dir = tmp();
  await new HistoryStore(dir).append("s", [
    { role: "user", content: "q" },
    { role: "tool", content: "r" },
  ]);
  expect(readFileSync(join(dir, "s.jsonl"), "utf8")).toBe('{"r":"user","t":"q"}\n{"r":"tool","t":"r"}\n');
});

test("repl answers piped lines in order, each seeing the ones before it", () => {
  const dir = tmp();
  cpSync("data/history/short.jsonl", join(dir, "short.jsonl"));
  const r = Bun.spawnSync(["bun", "src/repl.ts", "short", dir], { stdin: Buffer.from("a\nb\nc\n") });
  expect(r.stdout.toString()).toBe("echo<3>\necho<5>\necho<7>\n");
  const saved = readFileSync(join(dir, "short.jsonl"), "utf8").trim().split("\n").slice(2);
  expect(saved.map((l) => JSON.parse(l).t)).toEqual(["a", "echo<3>", "b", "echo<5>", "c", "echo<7>"]);
});
