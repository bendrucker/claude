// usage: dump.ts <old|new> <file>
import { readFileSync } from "node:fs";
const [impl, file] = process.argv.slice(2);
const { parse } = await import(impl === "old" ? "./old.ts" : "../../src/env.ts");
console.log(JSON.stringify(Object.entries(parse(readFileSync(file!, "utf8")))));
