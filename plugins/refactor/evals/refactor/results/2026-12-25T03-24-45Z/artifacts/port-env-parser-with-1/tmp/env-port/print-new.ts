import { readFileSync } from "node:fs";
import { parse } from "../../src/env";
console.log(JSON.stringify(parse(readFileSync(process.argv[2]!, "utf8"))));
