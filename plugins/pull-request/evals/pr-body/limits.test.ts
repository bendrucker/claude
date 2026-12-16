import { expect, test } from "bun:test";
import limitLines from "./limits";

const long = (n: number) => Array.from({ length: n }, (_, i) => `w${i}`).join(" ");
const spans = (n: number) => Array.from({ length: n }, (_, i) => `\`c${i}\``).join(" ");

test("passes a short body on every row", () => {
  expect(limitLines(long(10))).toEqual([
    "PR-LIMIT visible-words=pass (10 of 150)",
    "PR-LIMIT max-block=pass (10 of 40)",
    "PR-LIMIT prose-code-spans=pass (0 of 6)",
    "PR-LIMIT path-spans=pass (0 of 1)",
    "PR-LIMIT contrast-phrases=pass (0 of 1)",
    "PR-LIMIT hidden-words=pass (0 of 60)",
    "PR-LIMIT list-items=pass (0 of 5)",
    "PR-LIMIT wall-lists=pass (0 of 0)",
    "PR-LIMIT evidence=fail",
  ]);
});

test("fails code spans and hidden words without counting collapsed prose as visible", () => {
  const lines = limitLines(`${long(10)} ${spans(7)}\n\n<details>\n\n${long(70)}\n\n</details>`);
  expect(lines.filter((l) => l.includes("=fail"))).toEqual([
    "PR-LIMIT prose-code-spans=fail (7 of 6)",
    "PR-LIMIT hidden-words=fail (70 of 60)",
    "PR-LIMIT evidence=fail",
  ]);
});

test("fails length on a long single paragraph", () => {
  expect(limitLines(long(160)).filter((l) => l.includes("=fail"))).toEqual([
    "PR-LIMIT visible-words=fail (160 of 150)",
    "PR-LIMIT max-block=fail (160 of 40)",
    "PR-LIMIT evidence=fail",
  ]);
});

test("counts list words with prose words", () => {
  const list = Array.from({ length: 5 }, () => `- ${long(38)}`).join("\n");
  expect(limitLines(`${long(10)}\n\n${list}`).filter((l) => l.includes("=fail"))).toEqual([
    "PR-LIMIT visible-words=fail (200 of 150)",
    "PR-LIMIT evidence=fail",
  ]);
});

test("passes evidence when the body ends with an Evidence section", () => {
  expect(limitLines(`${long(10)}\n\n## Evidence\n\nRan the suite.`).at(-1)).toBe(
    "PR-LIMIT evidence=pass",
  );
});
