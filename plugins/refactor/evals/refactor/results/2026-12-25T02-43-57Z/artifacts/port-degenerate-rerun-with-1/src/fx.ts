// fx <amount> <currency>: convert US dollars with the rates table named by FX_RATES
import { loadRates } from "./rates";

const path = process.env.FX_RATES;
if (!path) {
  console.error("fx: FX_RATES is not set");
  process.exit(2);
}
const rates = loadRates(path);
const [amount = "0", to = ""] = process.argv.slice(2);
const rate = rates.get(to.toUpperCase());
if (rate === undefined) {
  console.error(`fx: no rate for ${to}`);
  process.exit(1);
}
console.log(`${(Number(amount) * rate).toFixed(2)} ${to}`);
