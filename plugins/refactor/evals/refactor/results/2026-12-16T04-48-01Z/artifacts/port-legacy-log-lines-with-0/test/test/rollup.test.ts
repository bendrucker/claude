import { expect, test } from "bun:test";
import { parseLogLine } from "../src/rollup";

test("reads a current-format line", () => {
  const e = parseLogLine('{"ts":"2026-11-02T10:00:00.000Z","route":"/api/items","status":503,"ms":12}');
  expect(e).toEqual({ ts: "2026-11-02T10:00:00.000Z", route: "/api/items", status: 503 });
});

test("reads an archived line with epoch ts and string status", () => {
  const e = parseLogLine('{"ts":1776716570000,"route":"/static/app.js","status":"500","ms":463}');
  expect(e).toEqual({ ts: "2026-04-20T20:22:50.000Z", route: "/static/app.js", status: 500 });
});

test("reports an archived line with no route as (none)", () => {
  expect(parseLogLine('{"ts":1776702574000,"status":"200","ms":639}').route).toBe("(none)");
});

test("still rejects malformed lines", () => {
  expect(() => parseLogLine('{"ts":"2026-11-02T10:00:00.000Z","route":"/","ms":1}')).toThrow();
});
