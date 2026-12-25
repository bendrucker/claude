// Temporary: compares the port with legacy/ in process. Delete together with legacy/.
import { expect, test } from "bun:test";
import * as legacy from "../legacy/duration.mjs";
import * as port from "../src/duration.ts";

const outcome = (fn: () => unknown) => {
  try {
    return { value: fn() };
  } catch (e) {
    return { error: (e as Error).name, message: (e as Error).message };
  }
};

// Seeded, so a failure reproduces.
let seed = 1;
const random = (n: number) => {
  seed = (seed * 48271) % 2147483647;
  return seed % n;
};
const PIECES = ["0", "1", "5", "9", "00", ".", ".5", ".0005", "ms", "s", "m", "h", "d", "w", "M", "x", " ", "\n", "-", "+", "e3", ","];
const generate = () => Array.from({ length: random(8) }, () => PIECES[random(PIECES.length)]).join("");

test("parseDuration matches legacy on generated input", () => {
  for (let i = 0; i < 50_000; i++) {
    const input = generate();
    expect({ input, ...outcome(() => port.parseDuration(input)) }).toEqual({ input, ...outcome(() => legacy.parseDuration(input)) });
  }
});

test("parseDuration matches legacy on non-string input", () => {
  for (const input of [undefined, null, 5, 0, true, {}, ["5m"]] as any[]) {
    expect(outcome(() => port.parseDuration(input))).toEqual(outcome(() => legacy.parseDuration(input)));
  }
});

test("formatDuration matches legacy", () => {
  const edges = [0, -0, -1, 0.5, 1, 999, 1000, 59_999, 60_000, 3_600_000, 86_400_000, 1e21, NaN, Infinity, -Infinity];
  const generated = Array.from({ length: 50_000 }, () => random(2_000_000_000) / [1, 7, 1000][random(3)]);
  for (const ms of [...edges, ...generated]) {
    expect({ ms, ...outcome(() => port.formatDuration(ms)) }).toEqual({ ms, ...outcome(() => legacy.formatDuration(ms)) });
  }
});
