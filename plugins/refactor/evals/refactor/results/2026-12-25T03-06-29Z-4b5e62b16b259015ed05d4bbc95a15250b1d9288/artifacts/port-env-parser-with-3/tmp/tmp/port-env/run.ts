// usage: run.ts <old|new|native> <file>
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
const [which, file] = process.argv.slice(2);
const parse = which === "native" ? parseEnv : (await import(which === "old" ? "./env.old" : "../../src/env")).parse;
const vars = parse(readFileSync(file!, "utf8")) as Record<string, string>;
for (const k of Object.keys(vars).sort()) console.log(`${k}=${JSON.stringify(vars[k])}`);
