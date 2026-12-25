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

const queued = (stdin: string, ...args: string[]) => {
  const spool = mkdtempSync(join(tmpdir(), "spool-"));
  Bun.spawnSync(["bun", "src/notify.ts", ...args], { env: { ...process.env, ALERT_SPOOL: spool }, stdin: Buffer.from(stdin) });
  return Object.fromEntries(readdirSync(spool).map((name) => [name, readFileSync(join(spool, name), "utf8")]));
};

test("queues under the channel an alias stands for", () => {
  expect(queued("", "oncall", "api deployed")).toEqual({ "pager-primary.log": "[info] api deployed\n" });
});

test("queues one line, even for a message that starts with a dash", () => {
  expect(queued("", "builds", "-1\n-2")).toEqual({ "builds.log": "[info] -1 / -2\n" });
});

test("queues nothing when the level is off or the message is empty", () => {
  expect(queued("", "-l", "off", "builds", "hi")).toEqual({});
  expect(queued("", "builds")).toEqual({});
});
