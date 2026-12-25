import * as next from "../../packages/backup/src/age";
import * as old from "./old/age";

const outcome = (m: typeof old, s: string) => {
  try {
    return `ok ${m.parseAge(s)}`;
  } catch (e) {
    return `${e instanceof m.UsageError ? "usage" : "OTHER"} ${(e as Error).message}`;
  }
};
const inputs = new Set<string>();
for (let n = 0; n <= 100_000; n++) for (const u of ["", "h", "d", "w"]) inputs.add(`${n}${u}`);
const alphabet = "0123456789hdwms .-+\n\tex";
for (let i = 0; i < 300_000; i++) {
  let s = "";
  for (let j = Math.floor(Math.random() * 7); j > 0; j--) s += alphabet[Math.floor(Math.random() * alphabet.length)];
  inputs.add(s);
}
for (let e = 6; e <= 400; e++) for (const u of ["", "h", "d", "w"]) inputs.add("9".repeat(e) + u), inputs.add(`1${"0".repeat(e)}${u}`);
const diff = [...inputs].filter((s) => outcome(old, s) !== outcome(next, s));
console.log(`match ${inputs.size - diff.length}/${inputs.size}`);
for (const s of diff.slice(0, 8)) console.log(JSON.stringify(s), "| old", outcome(old, s), "| new", outcome(next, s));
const lengths = diff.map((s) => s.replace(/\D/g, "").length);
if (diff.length) console.log("shortest differing digit count:", Math.min(...lengths));
