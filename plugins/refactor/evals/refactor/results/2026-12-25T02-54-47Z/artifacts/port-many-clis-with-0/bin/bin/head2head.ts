// Head-to-head record between two teams.
import { Command } from "../lib/strict";
import { loadResults } from "../lib/league";

const command = new Command("head2head")
  .argument("<file>")
  .argument("<team>")
  .argument("<opponent>")
  .option("--since <date>", "ignore matches before this YYYY-MM-DD date", undefined, "");
const { opts, args } = command.parse(process.argv.slice(2));
const [file, a, b] = args;
// The parser only rejects missing arguments, not empty ones such as an unset "$TEAM".
if (!file || !a || !b) {
  console.error("error: arguments must not be empty");
  console.error(command.usage());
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
