// Enormous weights, where charges are spaced finely enough to fall exactly on half a cent.
import { writeFileSync } from "node:fs";
let body = "id,grams,zone,subtotal,address\n", n = 0;
for (let e = 14; e <= 24; e++)
  for (let i = 0; i < 400; i++) body += `h${n++},${BigInt(10) ** BigInt(e) * BigInt(1000 + i * 17) / 1000n + BigInt(i * 1009)},${"ABC"[i % 3]},10,${i % 2 ? "remote" : "standard"}\n`;
writeFileSync("tmp/shipping/inputs/huge.csv", body);
