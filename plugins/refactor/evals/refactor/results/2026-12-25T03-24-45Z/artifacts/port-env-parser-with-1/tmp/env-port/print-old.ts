import { readFileSync } from "node:fs";
import { parse } from "./old";
console.log(JSON.stringify(parse(readFileSync(process.argv[2]!, "utf8"))));
