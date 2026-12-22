import { expect, test } from "bun:test";
import { parseDuration } from "./parse-duration";

test("parses seconds", () => {
  expect(parseDuration("1s")).toBe(1000);
});

test.todo("parses minutes");
test.todo("parses hours");
test.todo("rejects bad input");
