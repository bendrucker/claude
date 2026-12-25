// Print the league table for a results file (default data/season.csv).
import { acceptCamel, whole } from "../lib/args";
import { loadResults, table } from "../lib/league";
import { Command, oneOf } from "../lib/strict";

const { opts, args } = new Command("standings")
  .argument("[file]", "data/season.csv")
  .option("--top <n>", "rows to print", whole, 10)
  .option("--format <name>", "output format", oneOf("text", "csv"), "text")
  .option("--min-games <n>", "hide teams with fewer matches", whole, 0)
  .flag("--quiet", "no effect; scripts/nightly.sh passes it")
  .parse(acceptCamel(process.argv.slice(2), "minGames"));
const rows = table(loadResults(args[0]))
  .filter((row) => row.played >= opts.minGames)
  .slice(0, opts.top);
if (opts.format === "csv") {
  console.log("team,played,won,drawn,lost,points");
  for (const r of rows) console.log([r.team, r.played, r.won, r.drawn, r.lost, r.points].join(","));
} else {
  rows.forEach((r, i) => console.log(`${String(i + 1).padStart(2)}. ${r.team.padEnd(8)} ${String(r.points).padStart(3)}  (${r.won}-${r.drawn}-${r.lost})`));
}
