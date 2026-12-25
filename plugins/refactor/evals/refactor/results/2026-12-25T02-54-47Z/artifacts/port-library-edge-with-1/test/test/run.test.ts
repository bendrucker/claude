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

test("a command killed by something else is not reported as timed out", async () => {
  const result = await run(["sh", "-c", "kill -9 $$"], { timeoutMs: 5000 });
  expect(result).toEqual({ code: 137, timedOut: false, stdout: "" });
});

test.each([0, -5, 0.5, 100.5, NaN])("a timeout of %p still kills the command", async (timeoutMs) => {
  expect(await run(["sleep", "3"], { timeoutMs })).toEqual({ code: 137, timedOut: true, stdout: "" });
});

test("output held open past the timeout by a background process counts as timed out", async () => {
  const result = await run(["sh", "-c", "sleep 1 & echo hi"], { timeoutMs: 200 });
  expect(result).toEqual({ code: 0, timedOut: true, stdout: "hi\n" });
});
