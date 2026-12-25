// Check that a results file is in date order with no long gaps between matches.
// Exits 3 when it finds a problem and 2 when no file is given.
import { Command, number } from "../lib/strict";
import { loadResults } from "../lib/league";

// The file is declared optional because the parser would exit 1 when it is
// missing, and scripts/nightly.sh relies on exit 2 to mean "no cup log".
const { opts, args } = new Command("verify")
  .argument("[file]")
  .option("--max-gap <days>", "longest allowed gap between matches", number, 7)
  .parse(process.argv.slice(2));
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
