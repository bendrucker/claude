// Writes the inputs: shipped config, rendered deploy files, and one edge case per file.
import { mkdirSync, writeFileSync, copyFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const dir = "tmp/port-env/inputs";
mkdirSync(dir, { recursive: true });
for (const f of ["api", "base", "worker"]) copyFileSync(`config/${f}.env`, `${dir}/config-${f}.env`);
for (const s of ["api", "worker"]) writeFileSync(`${dir}/rendered-${s}.env`, execFileSync("deploy/render.sh", [s]));
const edges = [
  "# ports\nPORT=8080\n\nNAME='the api'\nexport REGION=eu\n",
  "A=1\nA=2", "A=#x", "A=a #b", 'A="x\\ny"', "A='${B}'", "B=1\nA=\"${B}\"\nC=${NOPE}", 'A="multi\nline"', "A='open\nB=2", "A=`bt`",
  "export\tA=1", "  export   A = 1 ", "export export A=1", "export=1", "export =1", "A\nB=2", "A=", "A= \n B=2", 'A="q" # c', "A=x=y", "  # c=1",
  "A=1\r\nB=2\r", "A=1\rB=2", "﻿A=1", "﻿# c=1", "constructor=1", "__proto__=1", '"A"=1', "a.b-c=1", "1A=1", "Ä=é",
  "A B=1", "=v", "export  =v", "A\tB=1", "A =1",
];
edges.forEach((e, i) => writeFileSync(`${dir}/edge-${String(i).padStart(2, "0")}.env`, e));
