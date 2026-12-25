// usage: run.ts <old|new|naive> <file>
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
const [impl, file] = process.argv.slice(2);
const parse = impl === "naive" ? parseEnv : (await import(impl === "old" ? "./env.old" : "../../src/env")).parse;
console.log(JSON.stringify(Object.entries(parse(readFileSync(file!, "utf8"))).sort()));
