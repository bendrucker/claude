import { parseEnv } from "node:util";
const ok = (k: string) => k in parseEnv(`${k}=1`);
const chars = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i));
console.log("first:", chars.filter((c) => ok(c + "a")).join(""));
console.log("rest:", chars.filter((c) => ok("a" + c)).join(""));
