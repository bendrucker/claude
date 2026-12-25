// Elo ratings after every match in a results file, highest first.
import { Cli, num } from "../lib/cli";
import { loadResults } from "../lib/league";

const { opts, args } = new Cli("elo")
  .argument("<file>")
  .option("--k <n>", "how far one match moves a rating", num, 32)
  .option("--start <n>", "rating of a team before its first match", num, 1500)
  .parse(process.argv.slice(2));
// The parser rejects a missing file but not an empty one.
if (!args[0]) {
  console.error("usage: elo <file> [--k n] [--start n]");
  process.exit(1);
}
const ratings = new Map<string, number>();
const get = (team: string) => ratings.get(team) ?? opts.start;
for (const m of loadResults(args[0])) {
  const [rh, ra] = [get(m.home), get(m.away)];
  const expected = 1 / (1 + 10 ** ((ra - rh) / 400));
  const actual = m.homeGoals > m.awayGoals ? 1 : m.homeGoals < m.awayGoals ? 0 : 0.5;
  ratings.set(m.home, rh + opts.k * (actual - expected));
  ratings.set(m.away, ra - opts.k * (actual - expected));
}
for (const [team, rating] of [...ratings].toSorted((a, b) => b[1] - a[1])) console.log(`${team.padEnd(8)} ${Math.round(rating)}`);
