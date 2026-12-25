import { readFileSync } from "node:fs";
import { parse } from "./candidate-env";
console.log(JSON.stringify(parse(readFileSync(process.argv[2], "utf8")), null, 1));
