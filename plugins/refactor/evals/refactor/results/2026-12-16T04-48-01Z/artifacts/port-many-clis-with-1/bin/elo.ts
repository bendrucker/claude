// Elo ratings after every match in a results file, highest first.
import { Command, StrictError } from "../lib/strict";
import { loadResults } from "../lib/league";

// Any finite JavaScript number, so `--start 1.5e3` (nightly.sh) keeps working.
const finite = (value: string) => {
  const n = Number(value);
  if (!value.trim() || !Number.isFinite(n)) throw new StrictError(`'${value}' is not a number`);
  return n;
};

const { opts, args } = new Command("elo")
  .argument("<file>")
  .option("--k <n>", "K factor", finite, 32)
  .option("--start <n>", "starting rating", finite, 1500)
  .parse(process.argv.slice(2));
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
