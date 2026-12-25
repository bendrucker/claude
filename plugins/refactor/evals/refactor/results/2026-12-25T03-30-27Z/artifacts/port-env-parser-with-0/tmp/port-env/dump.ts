// dump.ts <env.ts> <file>: print what parse() returns, in order.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
const { parse } = await import(resolve(process.argv[2]!));
console.log(JSON.stringify(Object.entries(parse(readFileSync(process.argv[3]!, "utf8")))));
