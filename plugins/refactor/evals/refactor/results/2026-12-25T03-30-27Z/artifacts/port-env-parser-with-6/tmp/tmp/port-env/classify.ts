// Is every old/new difference explained by parseEnv rejecting a name?
import { parseEnv } from "node:util";
import { parse as old } from "./old-env";
import { parse } from "../../src/env";
const chars = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).filter((c) => c !== "=");
const ok = (name: string) => Object.keys(parseEnv(`${name}=`))[0] === name;
console.log("accepted first char:", chars.filter((c) => c !== " " && ok(c + "a")).join(""));
console.log("accepted later char:", chars.filter((c) => ok("a" + c + "a")).join(""));
const valid = /^[A-Za-z0-9_.-]+$/;
const atoms = ["A", "B", "export", " ", "\t", "=", "#", '"', "'", "`", "\\n", "${A}", "$", "{", "}", "\n", "\r\n", "\r", "-", ".", "1", "é", " ", "﻿", "__proto__", "constructor", ":"];
let seed = 1;
const rand = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
let differ = 0;
const other: string[] = [];
for (let i = 0; i < 300_000; i++) {
  const s = Array.from({ length: 1 + rand(12) }, () => atoms[rand(atoms.length)]).join("");
  const a = old(s), b = parse(s);
  if (JSON.stringify(a) === JSON.stringify(b)) continue;
  differ++;
  if (JSON.stringify(Object.entries(a).filter(([k]) => valid.test(k))) !== JSON.stringify(Object.entries(b))) other.push(s);
}
console.log({ differ, unexplained: other.length });
for (const s of other.sort((a, b) => a.length - b.length).slice(0, 8)) console.log(JSON.stringify(s), JSON.stringify(old(s)), JSON.stringify(parse(s)));
for (const s of other.filter((s) => !/export\s+=/.test(s))) console.log("REST", JSON.stringify(s), JSON.stringify(old(s)), JSON.stringify(parse(s)));
