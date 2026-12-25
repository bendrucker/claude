import { expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Run a command with an empty spool, and return a reader for the channel logs it leaves there.
const run = (stdin: string, ...cmd: string[]) => {
  const spool = mkdtempSync(join(tmpdir(), "spool-"));
  const { exitCode } = Bun.spawnSync(cmd, { env: { ...process.env, ALERT_SPOOL: spool }, stdin: Buffer.from(stdin) });
  expect(exitCode).toBe(0);
  return (channel: string) => {
    const log = join(spool, `${channel}.log`);
    return existsSync(log) ? readFileSync(log, "utf8") : undefined;
  };
};
const notify = (stdin: string, ...args: string[]) => run(stdin, "bun", "src/notify.ts", ...args)("builds");

test("queues a message with its level", () => {
  expect(notify("", "-l", "warn", "builds", "main is red")).toBe("[warn] main is red\n");
});

test("reads the message from standard input", () => {
  expect(notify("main is green\n", "builds")).toBe("[info] main is green\n");
});

test("queues a message of several lines as one line", () => {
  expect(notify("a\nb\n", "builds")).toBe("[info] a / b\n");
});

test("queues a message that starts with a dash", () => {
  expect(notify("", "-l", "warn", "builds", "-5 degrees")).toBe("[warn] -5 degrees\n");
});

test("queues nothing for an empty message", () => {
  expect(notify("", "builds")).toBeUndefined();
  expect(notify("", "builds", "")).toBeUndefined();
});

test("deploy-done alerts the channel oncall stands for", () => {
  const log = run("", "ops/deploy-done.sh", "api");
  expect(log("pager-primary")).toBe("[info] api deployed\n");
  expect(log("oncall")).toBeUndefined();
});

test("disk-check sends full disks to the storage team as one alert", () => {
  const log = run("/ 95\n/home 91\n/tmp 3\n", "ops/disk-check.sh");
  expect(log("team-disks")).toBe("[warn] / is 95% full / /home is 91% full\n");
});

test("disk-check queues nothing when no disk is full", () => {
  expect(run("/ 5\n", "ops/disk-check.sh")("team-disks")).toBeUndefined();
});

test("job-alerts uses the default level for a blank one and skips jobs that are off", () => {
  const log = run("", "ops/job-alerts.sh");
  expect(log("jobs-backup")).toBe("[warn] backup is late\n");
  expect(log("jobs-reindex")).toBe("[info] reindex finished\n");
  expect(log("jobs-heartbeat")).toBeUndefined();
});
