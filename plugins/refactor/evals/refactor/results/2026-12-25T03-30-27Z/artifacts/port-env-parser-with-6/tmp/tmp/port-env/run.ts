// usage: run.ts <old|new> <env file>: print the parsed variables as JSON.
import { readFileSync } from "node:fs";
const [side, file] = process.argv.slice(2);
const { parse } = await import(side === "old" ? "./old-env" : "../../src/env");
console.log(JSON.stringify(parse(readFileSync(file!, "utf8"))));
