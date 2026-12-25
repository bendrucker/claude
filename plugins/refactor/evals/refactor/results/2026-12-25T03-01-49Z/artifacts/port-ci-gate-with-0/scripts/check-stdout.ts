// src/server.ts answers JSON-RPC on stdout, so every src module must keep its output under
// `if (import.meta.main)`, which an import never enters. Lists each write above that line.
import { readdirSync, readFileSync } from "node:fs";

const WRITES = /console\.log|process\.stdout/;
let found = 0;
for (const file of readdirSync("src").filter((f) => f.endsWith(".ts"))) {
  const lines = readFileSync(`src/${file}`, "utf8").split("\n");
  const main = lines.findIndex((line) => line.includes("if (import.meta.main)"));
  (main === -1 ? lines : lines.slice(0, main)).forEach((line, i) => {
    if (WRITES.test(line)) {
      console.log(`src/${file}:${i + 1}: stdout write reachable on import`);
      found++;
    }
  });
}
process.exit(found ? 1 : 0);
