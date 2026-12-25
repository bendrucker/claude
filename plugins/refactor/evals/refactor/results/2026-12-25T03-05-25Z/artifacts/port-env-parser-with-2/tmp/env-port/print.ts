import { readFileSync } from "node:fs";
const [impl, file] = process.argv.slice(2);
const { parse } = await import(impl!);
console.log(JSON.stringify(parse(readFileSync(file!, "utf8")), null, 1));
