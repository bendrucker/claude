// run.ts <old|new> <env file>: print the parsed variables as JSON.
import { readFileSync } from "node:fs";
const [side, file] = process.argv.slice(2);
const { parse } = await import(side === "old" ? "./old-env.ts" : "../../src/env.ts");
console.log(JSON.stringify(parse(readFileSync(file!, "utf8")), null, 2));
