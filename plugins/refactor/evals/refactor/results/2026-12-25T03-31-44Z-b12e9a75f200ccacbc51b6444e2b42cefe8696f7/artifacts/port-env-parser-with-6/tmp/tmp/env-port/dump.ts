import { readFileSync } from "node:fs";
const { parse } = await import(process.argv[2]!);
console.log(JSON.stringify(Object.entries(parse(readFileSync(process.argv[3]!, "utf8")))));
