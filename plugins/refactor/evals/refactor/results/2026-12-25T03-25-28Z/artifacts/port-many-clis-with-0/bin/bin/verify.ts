// Check that a results file is in date order with no long gaps between matches.
// Exits 3 when it finds a problem.
import { kebabOptions } from "../lib/argv";
import { Command, number } from "../lib/strict";
import { loadResults } from "../lib/league";

// The file is required, but declared optional because the parser would exit 1
// without it, and nightly.sh reads exit 2 as "no file given".
const { opts, args } = new Command("verify")
  .argument("[file]")
  .option("--max-gap <days>", "longest allowed gap between matches (default 7)", number, 7)
  .parse(kebabOptions(process.argv.slice(2)));
if (!args[0]) {
  console.error("usage: verify <file> [--max-gap days]");
  process.exit(2);
}
const matches = loadResults(args[0]);
const problems: string[] = [];
matches.forEach((m, i) => {
  if (i === 0) return;
  const prev = matches[i - 1].date;
  const gap = (Date.parse(m.date) - Date.parse(prev)) / 86_400_000;
  if (gap < 0) problems.push(`line ${i + 2}: ${m.date} comes before ${prev}`);
  else if (gap > opts.maxGap) problems.push(`line ${i + 2}: ${gap} days since ${prev}`);
});
for (const p of problems) console.log(p);
if (problems.length) process.exit(3);
console.log(`ok: ${matches.length} matches`);
