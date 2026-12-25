import { expect, test } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const run = (stdin: string, ...args: string[]) => {
  const spool = mkdtempSync(join(tmpdir(), "spool-"));
  const { exitCode } = Bun.spawnSync(["bun", "src/notify.ts", ...args], { env: { ...process.env, ALERT_SPOOL: spool }, stdin: Buffer.from(stdin) });
  expect(exitCode).toBe(0);
  return Object.fromEntries(readdirSync(spool).map((file) => [file, readFileSync(join(spool, file), "utf8")]));
};
const notify = (stdin: string, ...args: string[]) => run(stdin, ...args)["builds.log"];

test("queues a message with its level", () => {
  expect(notify("", "-l", "warn", "builds", "main is red")).toBe("[warn] main is red\n");
});

test("reads the message from standard input", () => {
  expect(notify("main is green\n", "builds")).toBe("[info] main is green\n");
});

test("queues to the channel an alias stands for", () => {
  expect(run("", "oncall", "api deployed")).toEqual({ "pager-primary.log": "[info] api deployed\n" });
});

test("keeps a multi-line message on one line", () => {
  expect(notify("/ is full\n/home is full\n", "builds")).toBe("[info] / is full / /home is full\n");
});

test("treats an empty level as info", () => {
  expect(notify("", "-l", "", "builds", "done")).toBe("[info] done\n");
});

test("queues nothing for level off or an empty message", () => {
  expect(run("", "-l", "off", "builds", "still running")).toEqual({});
  expect(run("", "builds")).toEqual({});
  expect(run("", "builds", "")).toEqual({});
});

test("accepts a message that starts with a dash", () => {
  expect(notify("", "builds", "-5 minutes")).toBe("[info] -5 minutes\n");
  expect(notify("", "-l", "warn", "builds", "--level")).toBe("[warn] --level\n");
  expect(notify("", "-l", "warn", "--", "builds", "-- x")).toBe("[warn] -- x\n");
});
