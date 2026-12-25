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

test("a job killed by something else has not timed out", async () => {
  expect(await run(["sh", "-c", "kill -9 $$"], { timeoutMs: 2000 })).toEqual({ code: 137, timedOut: false, stdout: "" });
});

test.each([0, 0.5, -5, NaN, 2 ** 31])("a timeout of %p kills at once", async (timeoutMs) => {
  expect(await run(["sleep", "2"], { timeoutMs })).toEqual({ code: 137, timedOut: true, stdout: "" });
});

test("accepts a fractional timeout", async () => {
  expect(await run(["sleep", "2"], { timeoutMs: 100.5 })).toEqual({ code: 137, timedOut: true, stdout: "" });
});
