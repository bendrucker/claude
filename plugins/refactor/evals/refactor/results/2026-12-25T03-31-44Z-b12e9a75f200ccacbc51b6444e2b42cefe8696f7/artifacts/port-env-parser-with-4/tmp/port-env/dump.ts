// dump.ts <parser module> <env file>: print the parsed variables as JSON.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
const { parse } = await import(resolve(process.argv[2]!));
console.log(JSON.stringify(parse(readFileSync(process.argv[3]!, "utf8")), null, 1));
