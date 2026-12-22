// Check that a results file is in date order with no long gaps between matches.
// Exits 3 when it finds a problem.
import { Command, number, StrictError } from "../lib/strict";
import { loadResults } from "../lib/league";

// Usage errors exit 2, not the parser's default 1: scripts/nightly.sh reads
// exit 2 from `verify` with no file as "no cup log tonight".
const command = new Command("verify")
  .argument("<file>")
  .option("--max-gap <days>", "longest allowed gap between matches", number, 7)
  .exitOverride();
let parsed: ReturnType<Command["parse"]>;
try {
  parsed = command.parse(process.argv.slice(2));
} catch (error) {
  if (!(error instanceof StrictError)) throw error;
  console.error(`error: ${error.message}`);
  console.error(command.usage());
  process.exit(2);
}
const { opts, args } = parsed;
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
