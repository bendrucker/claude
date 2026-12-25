import { readFileSync } from "node:fs";
const [which, file] = process.argv.slice(2);
const { parse } = await import(which === "old" ? "./old-env.ts" : "../../src/env.ts");
console.log(JSON.stringify(parse(readFileSync(file!, "utf8")), null, 1));
