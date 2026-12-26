// Head-to-head record between two teams.
import { Command } from "../lib/strict";
import { loadResults } from "../lib/league";

const cli = new Command("head2head")
  .argument("<file>")
  .argument("<team>")
  .argument("<opponent>")
  .option("--since <date>", "count matches from this date on, YYYY-MM-DD", undefined, "");
const { opts, args } = cli.parse(process.argv.slice(2));
const [file, a, b] = args;
// The parser accepts an empty string, such as an unset shell variable in quotes.
if (!file || !a || !b) {
  console.error(cli.usage());
  process.exit(1);
}
const games = loadResults(file).filter((m) => m.date >= opts.since && [m.home, m.away].toSorted().join() === [a, b].toSorted().join());
let [winsA, winsB, drawn] = [0, 0, 0];
for (const m of games) {
  const goalsA = m.home === a ? m.homeGoals : m.awayGoals;
  const goalsB = m.home === a ? m.awayGoals : m.homeGoals;
  if (goalsA > goalsB) winsA++;
  else if (goalsB > goalsA) winsB++;
  else drawn++;
}
console.log(`${a} ${winsA} - ${winsB} ${b} (${drawn} drawn, ${games.length} played)`);
