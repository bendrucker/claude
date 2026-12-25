import { parseEnv } from "node:util";
const dropped: string[] = [];
for (let c = 32; c < 127; c++) {
  const ch = String.fromCharCode(c);
  if (ch === "=") continue;
  const k = `a${ch}b`;
  if ((parseEnv(`${k}=1`) as any)[k] !== "1") dropped.push(ch);
}
console.log("dropped in keys:", JSON.stringify(dropped.join("")));
for (const t of ["=1", "é=1", "1A=2", "a.b=1", "a-b=1", "export =1", "K=  x  ", "K=\fx\v"]) console.log(JSON.stringify(t), JSON.stringify(parseEnv(t)));
