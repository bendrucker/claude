import { readFileSync, writeFileSync } from "node:fs";
const cases: string[][] = [];
// Callers: README, tests, import.sh over the real export.
cases.push(["set","B1","-v=1450"], ["set","B2","--value","=B1*0.3"], ["get","B2"], ["set","C4","-v","12","-f","s.tsv"],
  ["set","C4","--value","13","-f","s.tsv"], ["get","C4","-f","s.tsv"], ["set","c4","-v","1"]);
for (const line of readFileSync("data/budget.csv","utf8").trim().split("\n").slice(1)) {
  const i = line.indexOf(",");
  cases.push(["set", line.slice(0,i), "-v", line.slice(i+1), "-f", "data/sheet.tsv"]);
}
// Edges.
for (const v of ["", "=1", "-5", "--", "-", "-v=3", "-f=x", "--value=9", "a b", "a\nb", "a=b"]) {
  cases.push(["set","A1","-v",v], ["set","A1",`-v=${v}`], ["set","A1",`--value=${v}`], ["set","A1","--value",v]);
}
cases.push([], ["set"], ["get"], ["get","Z9"], ["bogus","A1"], ["set","A1"], ["set","A1","-v"], ["get","B1","-f"],
  ["get","B1","-f=other"], ["get","B1","--file=data/sheet.tsv"], ["get","B1","extra"], ["set","A1","stray","-v","1","more"],
  ["set","A1","-v1450"], ["set","A1","-value","x"], ["get","--","B1"], ["get","B1","--"], ["get","-x"], ["get","--nope=1"],
  ["get","--v=1","B1"], ["get","-5"], ["get",""], ["get","","B1"], ["set","A1","-v","1","-v","2"], ["get","B1","--constructor","x"]);
// Random argument lists, fixed seed.
const tokens = ["B1","B2","c4","x","","-","--","-v","-f","--value","--file","-v=1","-v=","-f=o.tsv","--value=2","--file=o.tsv",
  "-v7","-fo","-x","--nope","-V","=A1","-5","---v"];
let seed = 1;
const rand = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
for (let n = 0; n < 1500; n++) {
  const argv = [["set","get"][rand(2)]];
  if (rand(3)) argv.push("B1");
  for (let k = rand(5); k > 0; k--) argv.push(tokens[rand(tokens.length)]);
  cases.push(argv);
}
[...new Set(cases.map((c) => JSON.stringify(c)))].forEach((c, i) =>
  writeFileSync(`tmp/port/inputs/${String(i).padStart(4,"0")}.json`, c));
