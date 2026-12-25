// usage: bun dump.ts <module> <env file>
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
const { parse } = await import(resolve(process.argv[2]!));
const vars = parse(readFileSync(process.argv[3]!, "utf8"));
console.log(JSON.stringify(Object.fromEntries(Object.entries(vars).sort()), null, 1));
