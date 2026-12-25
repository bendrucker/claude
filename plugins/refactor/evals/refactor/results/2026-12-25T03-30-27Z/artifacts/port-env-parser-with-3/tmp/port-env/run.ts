// usage: run.ts <old|new> <env file>: print the parsed variables in order.
import { readFileSync } from "node:fs";
const [which, file] = process.argv.slice(2);
const { parse } = await import(which === "old" ? "./env.old" : "../../src/env");
console.log(JSON.stringify(Object.entries(parse(readFileSync(file!, "utf8"))), null, 1));
