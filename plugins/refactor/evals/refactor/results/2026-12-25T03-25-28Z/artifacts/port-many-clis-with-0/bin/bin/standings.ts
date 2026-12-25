// Print the league table for a results file (default data/season.csv).
import { kebabOptions } from "../lib/argv";
import { Command, int, oneOf } from "../lib/strict";
import { loadResults, table } from "../lib/league";

const { opts, args } = new Command("standings")
  .argument("[file]", "data/season.csv")
  .option("--top <n>", "rows to print (default 10)", int, 10)
  .option("--format <name>", "text or csv (default text)", oneOf("text", "csv"), "text")
  .option("--min-games <n>", "leave out teams with fewer matches (default 0)", int, 0)
  .parse(kebabOptions(process.argv.slice(2)));
const rows = table(loadResults(args[0]))
  .filter((row) => row.played >= opts.minGames)
  .slice(0, opts.top);
if (opts.format === "csv") {
  console.log("team,played,won,drawn,lost,points");
  for (const r of rows) console.log([r.team, r.played, r.won, r.drawn, r.lost, r.points].join(","));
} else {
  rows.forEach((r, i) => console.log(`${String(i + 1).padStart(2)}. ${r.team.padEnd(8)} ${String(r.points).padStart(3)}  (${r.won}-${r.drawn}-${r.lost})`));
}
