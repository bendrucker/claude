// dump.ts <module> <envfile>: print what parse() returns.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
const { parse } = await import(resolve(process.argv[2]!));
console.log(JSON.stringify(Object.entries(parse(readFileSync(process.argv[3]!, "utf8"))).sort(), null, 1));
