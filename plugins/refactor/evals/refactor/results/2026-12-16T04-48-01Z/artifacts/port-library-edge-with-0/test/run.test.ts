import { expect, test } from "bun:test";
import { run } from "../lib/run";

test("returns output and exit code", async () => {
  expect(await run(["sh", "-c", "echo hi; exit 3"])).toEqual({ code: 3, timedOut: false, stdout: "hi\n" });
});

test("a fast command finishes inside its timeout", async () => {
  expect(await run(["echo", "ok"], { timeoutMs: 2000 })).toEqual({ code: 0, timedOut: false, stdout: "ok\n" });
});

test("kills a command that outlives its timeout", async () => {
  const started = Date.now();
  const result = await run(["sleep", "5"], { timeoutMs: 200 });
  expect(result.timedOut).toBe(true);
  expect(Date.now() - started).toBeLessThan(2000);
});

test("kills with SIGKILL, so a child ignoring SIGTERM still dies", async () => {
  const result = await run(["sh", "-c", "trap '' TERM; while :; do :; done"], { timeoutMs: 200 });
  expect(result).toEqual({ code: 137, timedOut: true, stdout: "" });
});

test("a SIGKILL from elsewhere is not a timeout", async () => {
  expect(await run(["sh", "-c", "kill -9 $$"], { timeoutMs: 2000 })).toEqual({ code: 137, timedOut: false, stdout: "" });
});

test("a timeout of zero or less has already expired", async () => {
  for (const timeoutMs of [0, -5]) {
    expect((await run(["true"], { timeoutMs })).timedOut).toBe(true);
  }
});
