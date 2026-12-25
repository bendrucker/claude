import { expect, test } from "bun:test";
import { parseEvent } from "../src/event";

test("parses a proxy line", () => {
  const line = '{"ts":"2026-11-02T10:00:00.000Z","route":"/api/items","status":200,"ms":12}';
  expect(parseEvent(line).route).toBe("/api/items");
});

test("rejects a line with no status", () => {
  expect(() => parseEvent('{"ts":"2026-11-02T10:00:00.000Z","route":"/","ms":1}')).toThrow();
});
