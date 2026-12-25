// usage: run.ts <old|new> <env file>: print the parsed variables in insertion order.
import { readFileSync } from "node:fs";
const { parse } = await import(process.argv[2] === "old" ? "./old-env" : "../../src/env");
console.log(JSON.stringify(Object.entries(parse(readFileSync(process.argv[3]!, "utf8"))), null, 1));
