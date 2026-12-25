// Finds weights whose charge lands exactly on half a cent, then writes them as an input.
import { writeFileSync } from "node:fs";
let body = "id,grams,zone,subtotal,address\n", found = 0, differs = 0;
for (const [zone, rate] of [["A", 4.2], ["B", 6.1], ["C", 9.8]] as const)
  for (const remote of [false, true])
    for (let kg = 1; kg <= 2_000_000 && found < 5000; kg++) {
      const cost = (rate + (kg - 1) * 1.35 + (remote ? 3 : 0)) * 1.08;
      if ((cost * 8) % 2 !== 1) continue;
      found++;
      const down = Math.floor(cost * 100);
      if (((down + (down % 2)) / 100).toFixed(2) !== cost.toFixed(2)) differs++;
      body += `t${found},${kg * 1000},${zone},10,${remote ? "remote" : "standard"}\n`;
    }
writeFileSync("tmp/shipping/inputs/ties.csv", body);
console.log({ found, differs });
