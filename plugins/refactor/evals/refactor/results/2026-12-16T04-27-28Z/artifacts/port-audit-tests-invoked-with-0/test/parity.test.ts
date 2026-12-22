// Differential test: the TypeScript port must agree with legacy/duration.mjs.
// Delete this file together with legacy/ at cutover.
import { expect, test } from "bun:test";
import * as legacy from "../legacy/duration.mjs";
import * as port from "../src/duration.ts";

const outcome = (fn: () => unknown) => {
  try { return { ok: fn() }; } catch (e: any) { return { err: `${e.name}: ${e.message}` }; }
};

let seed = 12345;
const rand = (n: number) => ((seed = (seed * 1103515245 + 12345) >>> 0) % n);
const pick = <T>(xs: readonly T[]) => xs[rand(xs.length)];
const ATOMS = ["0", "1", "5", "10", "1.5", "0.4", "0.5", "1.0005", ".5", "ms", "s", "m", "h", "d", "w", " ", "x", "-", "e3"];

test("parse/format agree with legacy on generated inputs", () => {
  for (let i = 0; i < 20_000; i++) {
    const s = Array.from({ length: 1 + rand(6) }, () => pick(ATOMS)).join("");
    expect([s, outcome(() => port.parseDuration(s))]).toEqual([s, outcome(() => legacy.parseDuration(s))]);
    const n = rand(4) === 0 ? rand(3) - 1 : rand(200_000_000);
    expect([n, outcome(() => port.formatDuration(n))]).toEqual([n, outcome(() => legacy.formatDuration(n))]);
  }
});
