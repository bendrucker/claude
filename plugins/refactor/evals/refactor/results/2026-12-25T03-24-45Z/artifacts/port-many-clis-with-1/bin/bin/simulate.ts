// Simulate a knockout night: each round one player wins, chosen by a seeded generator.
import { whole } from "../lib/args";
import { Command } from "../lib/strict";

const { opts } = new Command("simulate")
  .option("--rounds <n>", "rounds to play", whole, 3)
  .option("--seed <n>", "generator seed", whole, 1)
  .option("--players <n>", "number of players", whole, 4)
  .parse(process.argv.slice(2));
let state = opts.seed;
const next = () => (state = (state * 48271) % 2147483647);
const wins = Array.from({ length: opts.players }, () => 0);
for (let round = 1; round <= opts.rounds; round++) {
  const winner = next() % opts.players;
  wins[winner]++;
  console.log(`round ${round}: player ${winner + 1}`);
}
console.log(`rounds ${opts.rounds}, leader player ${wins.indexOf(Math.max(...wins)) + 1}`);
