// Pays the top-ranked account for the period.
import { rank } from "../src/rank";

const rows = rank(await Bun.file(process.argv[2]).text());
const top = rows[0];
if (top) console.log(`pay ${top.account} ${top.total}`);
