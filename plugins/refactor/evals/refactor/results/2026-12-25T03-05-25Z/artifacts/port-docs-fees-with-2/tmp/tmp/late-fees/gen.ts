import { writeFileSync } from "node:fs";
const d = "tmp/late-fees/inputs";
const H = "id,amount,days_late,status\n";
const rows = (name: string, body: string) => writeFileSync(`${d}/${name}.csv`, H + body);
writeFileSync(`${d}/empty.csv`, "");
rows("header-only", "");
rows("month-boundaries", [10,11,39,40,41,69,70,71,99,100,101,280,281,10000].map((n) => `A${n},1000.00,${n},open`).join("\n") + "\n");
rows("threshold", ["66.66","66.67","66.73","67","133.33","133.34"].map((a, i) => `T${i},${a},12,open`).join("\n") + "\n");
rows("status", ["paid","disputed","Paid"," paid","paid ","open","","void"].map((s, i) => `S${i},500,50,${s}`).join("\n") + "\n");
rows("crlf", "C1,500,50,paid\r\nC2,500,50,open\r\nC3,500,50\r\n");
rows("no-final-newline", "N1,500,50,open");
rows("shapes", "\nX\nX2,500\nX3,500,50\nX4,500,50,paid,extra\nX5,1,200.00,50,open\n\"X6\",\"500\",50,open\n,500,50,open\n");
rows("numbers", [" 500","500abc","0x1F4","5e2","$500","-500","+500",".5e3","inf","+inf","-inf","1e999","-1e999","1e22","1e30","", "+inf x","\t500"].map((a, i) => `M${i},${a},50,open`).join("\n") + "\n");
rows("days", [" 50","50d","","-5","10.0001","40.5","+inf","1e999","abc"].map((n, i) => `D${i},500,${n},open`).join("\n") + "\n");
rows("bytes", "é-ü,500,50,open\n\u{1F600},500,50,open\n");
writeFileSync(`${d}/latin1.csv`, Buffer.from(H + "\xe9\xff\x00z,500,50,open\n", "latin1"));
writeFileSync(`${d}/bom.csv`, "﻿" + H + "B1,500,50,open\n");
// Seeded, so every run generates the same files.
let seed = 1;
const rand = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
for (let f = 0; f < 300; f++) {
  const body = Array.from({ length: 1 + rand(200) }, (_, i) => {
    const amount = rand(4) === 0 ? (rand(20000) / 100).toFixed(2) : (rand(5_000_000) / 100).toFixed(rand(4));
    return `R${i},${amount},${rand(400) - 20},${["open","paid","disputed",""][rand(4)]}`;
  }).join("\n");
  rows(`random-${f}`, body + "\n");
}
rows("nan", "P1,+nan,50,open\nP2,-nan,50,open\nP3,500,+nan,open\nP4,500,-nan,open\n");
