import * as old from "./old/age";
import * as now from "../../packages/backup/src/age";
const see = (m: typeof old, s: string) => {
  try { return `ok ${m.parseAge(s)}`; } catch (e) { return `${e instanceof m.UsageError} ${(e as Error).message}`; }
};
const parts = ["0", "1", "7", "9", "30", "00", "h", "d", "w", "m", "s", "ms", "y", "D", " ", "\n", "\t", "-", "+", ".", "e", "_", "３", ""];
let n = 0, ok = 0, bad = 0;
for (let i = 0; i < 300_000; i++) {
  let s = "";
  for (let j = Math.floor(Math.random() * 6); j > 0; j--) s += parts[Math.floor(Math.random() * parts.length)];
  const a = see(old, s), b = see(now, s);
  n++; if (a.startsWith("ok")) ok++;
  if (a !== b && bad++ < 5) console.log(JSON.stringify(s), a, "|", b);
}
console.log({ compared: n, accepted: ok, differences: bad });
