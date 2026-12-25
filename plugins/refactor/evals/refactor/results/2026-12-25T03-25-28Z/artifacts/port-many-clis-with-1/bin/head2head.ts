// Head-to-head record between two teams.
import { Cli } from "../lib/cli";
import { loadResults } from "../lib/league";

const { opts, args } = new Cli("head2head")
  .argument("<file>")
  .argument("<team>")
  .argument("<opponent>")
  .option("--since <date>", "only count matches from this date, YYYY-MM-DD", undefined, "")
  .parse(process.argv.slice(2));
const [file, a, b] = args;
// The parser rejects missing arguments but not empty ones.
if (!file || !a || !b) {
  console.error("usage: head2head <file> <team> <team> [--since YYYY-MM-DD]");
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
