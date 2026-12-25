// Check that a results file is in date order with no long gaps between matches.
// Exits 3 when it finds a problem.
import { camelAliases, decimal } from "../lib/cli";
import { loadResults } from "../lib/league";
import { Command } from "../lib/strict";

// The file is optional to the parser so that a missing one still exits 2,
// which scripts/nightly.sh reads as "no cup log tonight".
const { opts, args } = new Command("verify")
  .argument("[file]")
  .option("--max-gap <days>", "longest allowed gap between matches", decimal, 7)
  .parse(camelAliases(process.argv.slice(2), "--maxGap"));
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
