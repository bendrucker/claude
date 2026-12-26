// Repository lint: no suppressed type errors, no `any`, no `var`. With no arguments it checks
// every .ts file under src, scripts, and test, otherwise only the files named.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const RULES: [RegExp, string][] = [
  [/@ts-(ignore|expect-error|nocheck)/, "suppressed type error"],
  [/\bas any\b|:\s*any\b/, "explicit any"],
  [/^\s*var\s/, "var declaration"],
];
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : f.endsWith(".ts") ? [join(dir, f)] : []));
const files = process.argv.length > 2 ? process.argv.slice(2) : ["src", "scripts", "test"].flatMap(walk);
let problems = 0;
for (const file of files) {
  readFileSync(file, "utf8")
    .split("\n")
    .forEach((line, i) => {
      for (const [pattern, message] of RULES) {
        if (pattern.test(line)) {
          console.log(`${file}:${i + 1}: ${message}`);
          problems++;
        }
      }
    });
}
console.log(`lint: ${files.length} files, ${problems} problems`);
process.exit(problems ? 1 : 0);
