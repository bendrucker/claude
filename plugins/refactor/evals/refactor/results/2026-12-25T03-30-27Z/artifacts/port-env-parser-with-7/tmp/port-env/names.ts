import { parseEnv } from "node:util";
const ok = (k: string) => Object.keys(parseEnv(`${k}=v`)).includes(k);
const chars = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).concat("é");
console.log("accepted first:", chars.filter((c) => ok(c + "a")).join(""));
console.log("accepted later:", chars.filter((c) => ok("a" + c + "a")).join(""));
