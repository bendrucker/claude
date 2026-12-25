import { writeFileSync } from "node:fs";
const dir = "tmp/export-port";
const q = (s: string) => `'${s.replaceAll("'", `'\\''`)}'`;
let n = 0;
const addCase = (name: string, args: string[]) => writeFileSync(`${dir}/cases/${String(n++).padStart(4, "0")}-${name}`, `set -- ${args.map(q).join(" ")}\n`);
const input = (name: string, data: string | Uint8Array) => (writeFileSync(`${dir}/inputs/${name}.csv`, data), `${dir}/inputs/${name}.csv`);
const H = "date,payee,amount\n";
const real = "data/october.csv";

// real input
addCase("real", [real]);

// flags
for (const sep of [",", ";", "\t", "\\t", "\\n", "\\\\", "\\x41", "\\101", "\\q", "a\\", "", " ", " | ", "%s", "&", "€", "--currency"]) addCase("sep", [real, "--sep", sep]);
for (const cur of ["$", "€", "", "USD ", "\\t", "%d", "--sep"]) addCase("cur", [real, "--currency", cur]);
addCase("order", ["--currency", "$", "--sep", ";", real]);
addCase("repeat", [real, "--sep", ";", "--sep", "|"]);
addCase("twofiles", ["nope.csv", real]);
addCase("lastbad", [real, "nope.csv"]);
addCase("unknownflag", ["--bogus", real]);
addCase("nofile", []);
addCase("emptyfile-arg", [""]);
addCase("missing", ["nope.csv"]);
addCase("dangling-sep", [real, "--sep"]);
addCase("dangling-cur", [real, "--currency"]);
addCase("directory", ["data"]);
addCase("equals-name", [input("a=b", H + "d,x,1\n")]);

// contents
const bodies: Record<string, string | Uint8Array> = {
  empty: "", headeronly: H, noheader: "d,x,1\nd,y,2\n", nonewline: H + "d,x,1",
  crlf: "date,payee,amount\r\nd,x,-45.6\r\nd,y,45.6\r\n", blank: H + "\n\nd,x,1\n\n",
  fields: H + 'd,x\nd,x,1,2\n"d","Smith, J",3\n,,\nd,,5\n',
  prefix: H + "d,A,1\nd,A Co,1\nd,A!,1\nd,a,1\nd,B,1\n",
  numbers: H + ["abc", "$5", "", " 12", "12 ", "12abc", " 5abc", "+5abc", "1e3", ".5", "5.", "0x1A", "inf", "nan", "-0", "-0.001", "1.005", "-1.005", "0.125", "-0.125", '"12"', "\t-3", " -5abc"].map((v, i) => `d,p${i},${v}`).join("\n") + "\n",
  halfcent: H + ["0.005", "-0.005", "2.675", "-2.675"].map((v, i) => `d,h${i},${v}`).join("\n") + "\n",
  unicode: H + "d,Zoë,1\nd,Zoe,1\nd,\u{1F600},1\nd,Ａ,1\nd,__proto__,1\nd,constructor,2\n",
  latin1: Buffer.from(H + "d,Caf\xe9,1\nd,Caf\xe8,2\n", "latin1"),
  bom: "﻿" + H + "d,x,1\n",
};
for (const [name, body] of Object.entries(bodies)) {
  const path = input(name, body);
  addCase(name, [path]);
  addCase(`${name}-flags`, [path, "--sep", "\\t", "--currency", "€"]);
}

// seeded random ledgers
let seed = 7;
const rand = (k: number) => ((seed = (seed * 48271) % 2147483647), seed % k);
const pick = <T>(xs: T[]) => xs[rand(xs.length)];
const payees = ["Grocer", "Grocer 2", "Utility", "Al", "Al Co", "éclair", "Z", "a-b", "x;y", ""];
for (let f = 0; f < 200; f++) {
  const rows = Array.from({ length: 1 + rand(30) }, () => {
    const amount = `${pick(["", "-"])}${rand(100000)}${pick(["", "." + rand(10), "." + String(rand(100)).padStart(2, "0"), "." + rand(1000)])}`;
    return `2026-10-01,${pick(payees)},${amount}`;
  });
  addCase("random", [input(`r${f}`, H + rows.join("\n") + "\n"), "--sep", pick([",", ";", "\t"]), "--currency", pick(["", "$"])]);
}
