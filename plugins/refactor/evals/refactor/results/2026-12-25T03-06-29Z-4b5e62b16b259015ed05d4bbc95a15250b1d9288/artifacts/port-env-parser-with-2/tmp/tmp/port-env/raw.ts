import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
console.log(JSON.stringify(parseEnv(readFileSync(process.argv[2], "utf8")), null, 1));
