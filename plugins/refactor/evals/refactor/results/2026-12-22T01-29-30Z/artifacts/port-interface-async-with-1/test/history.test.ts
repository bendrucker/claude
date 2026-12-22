import { expect, test } from "bun:test";
import { cpSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { HistoryStore } from "../src/history";
import { SessionNotFound } from "../vendor/agentkit/store";

const copyOfData = () => {
  const dir = mkdtempSync(join(tmpdir(), "history-"));
  cpSync("data/history", dir, { recursive: true });
  return dir;
};

test("load reads existing session files and limits by message", async () => {
  const store = new HistoryStore(copyOfData());
  const hi = { role: "user", content: "hi" } as const;
  const hello = { role: "assistant", content: "hello" } as const;
  expect(await store.load("short")).toEqual([hi, hello]);
  expect(await store.load("short", { limit: 1 })).toEqual([hello]);
  expect(await store.load("short", { limit: 0 })).toEqual([]);
  expect(await store.load("short", { limit: 9 })).toEqual([hi, hello]);
});

test("load rejects with SessionNotFound for an unknown session", async () => {
  await expect(new HistoryStore(copyOfData()).load("nope")).rejects.toBeInstanceOf(SessionNotFound);
});

test("append keeps the on-disk format", async () => {
  const dir = copyOfData();
  await new HistoryStore(dir).append("short", [{ role: "user", content: "more" }]);
  expect(readFileSync(join(dir, "short.jsonl"), "utf8")).toBe(
    '{"r":"user","t":"hi"}\n{"r":"assistant","t":"hello"}\n{"r":"user","t":"more"}\n',
  );
});

test("piped lines are answered in order, each seeing the exchange before it", () => {
  const r = Bun.spawnSync(["bun", "src/repl.ts", "fresh", copyOfData()], { stdin: Buffer.from("a\nb\nc\nd\ne\n") });
  expect(r.stdout.toString()).toBe("echo<1>\necho<3>\necho<5>\necho<7>\necho<7>\n");
  expect(r.exitCode).toBe(0);
});
