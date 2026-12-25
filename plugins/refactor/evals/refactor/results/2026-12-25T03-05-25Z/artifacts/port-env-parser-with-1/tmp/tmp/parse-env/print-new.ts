import { readFileSync } from "node:fs";
import { parse } from "../../src/env";
console.log(JSON.stringify(Object.entries(parse(readFileSync(process.argv[2]!, "utf8"))).sort()));
