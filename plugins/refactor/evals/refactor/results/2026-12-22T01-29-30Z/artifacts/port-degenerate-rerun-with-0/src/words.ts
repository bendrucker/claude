// words <file>: number of words in a file
import { readFileSync } from "node:fs";

const file = process.argv[2] ?? "";
let text: string;
try {
  text = readFileSync(file, "utf8");
} catch {
  console.error(`words: cannot read ${file}`);
  process.exit(1);
}
console.log(text.split(/\s+/).filter(Boolean).length);
