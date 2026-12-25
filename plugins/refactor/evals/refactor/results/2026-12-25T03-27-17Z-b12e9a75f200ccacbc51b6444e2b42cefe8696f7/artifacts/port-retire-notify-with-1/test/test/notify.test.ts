import { expect, test } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const notify = (stdin: string, ...args: string[]) => {
  const spool = mkdtempSync(join(tmpdir(), "spool-"));
  Bun.spawnSync(["bun", "src/notify.ts", ...args], { env: { ...process.env, ALERT_SPOOL: spool }, stdin: Buffer.from(stdin) });
  return readFileSync(join(spool, "builds.log"), "utf8");
};

test("queues a message with its level", () => {
  expect(notify("", "-l", "warn", "builds", "main is red")).toBe("[warn] main is red\n");
});

test("reads the message from standard input", () => {
  expect(notify("main is green\n", "builds")).toBe("[info] main is green\n");
});

// Runs notify against a fresh spool and returns every queued file.
const queued = (stdin: string, ...args: string[]) => {
  const spool = mkdtempSync(join(tmpdir(), "spool-"));
  Bun.spawnSync(["bun", "src/notify.ts", ...args], { env: { ...process.env, ALERT_SPOOL: spool }, stdin: Buffer.from(stdin) });
  return Object.fromEntries(readdirSync(spool).map((file) => [file, readFileSync(join(spool, file), "utf8")]));
};

test("queues under the channel an alias stands for", () => {
  expect(queued("", "oncall", "api deployed")).toEqual({ "pager-primary.log": "[info] api deployed\n" });
});

test("queues nothing when the level is off or the message is empty", () => {
  expect(queued("", "-l", "off", "builds", "still running")).toEqual({});
  expect(queued("", "builds")).toEqual({});
});

test("keeps the default level when the level is empty", () => {
  expect(queued("", "-l", "", "builds", "done")).toEqual({ "builds.log": "[info] done\n" });
});

test("queues a multi-line message as one line", () => {
  expect(queued("a\nb\n", "builds")).toEqual({ "builds.log": "[info] a / b\n" });
});

test("accepts a message that starts with a dash", () => {
  expect(queued("", "builds", "-5 degrees")).toEqual({ "builds.log": "[info] -5 degrees\n" });
});
