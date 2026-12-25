import { parse as old } from "./env.old";
import { parse as next } from "../../src/env";
const dropped: string[] = [];
for (let c = 32; c < 127; c++) {
  const ch = String.fromCharCode(c);
  for (const name of [`${ch}AB`, `A${ch}B`, `AB${ch}`]) {
    const t = `${name}=1`;
    if (JSON.stringify(old(t)) !== JSON.stringify(next(t))) dropped.push(name);
  }
}
console.log(JSON.stringify(dropped));
for (const t of ["=1", "é=1", "export =1"]) console.log(JSON.stringify(t), JSON.stringify(old(t)), JSON.stringify(next(t)));
