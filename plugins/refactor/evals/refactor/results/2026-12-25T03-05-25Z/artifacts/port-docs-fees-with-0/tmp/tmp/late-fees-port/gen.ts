// Writes edge-case and seeded random invoice files for the differential run.
const dir = new URL("./inputs/", import.meta.url).pathname;
const header = "id,amount,days_late,status\n";
const edge: Record<string, string> = {
  empty: "",
  "header-only": header,
  "no-trailing-newline": header + "A,1200,45,open",
  crlf: "id,amount,days_late,status\r\nA,1200,45,paid\r\nB,1200,45,open\r\n",
  "blank-and-short": header + "\nA\nB,100\nC,1000,50\n,,,\n",
  statuses: header + "A,1000,50,disputed\nB,1000,50,PAID\nC,1000,50, paid\nD,1000,50,\n",
  "quoted-extra": header + '"A",1000,50,open,x\nB,"1,000",50,open\n"C,D",1000,50,open\n',
  numbers: header + ["1e3", " 1000", "1000abc", "$1000", "0x400", ".5e4", "1000.", "-500", "+700", "inf", "Infinity", "nan", "1_000", "", "1e", "\t900"]
    .map((v, i) => `A${i},${v},50,open\nD${i},1000,${v},open`).join("\n") + "\n",
  utf8: "﻿" + header + "Ünï-1,1000,50,open\n",
  large: header + "A,987654321012.34,500,open\nB,123456789.99,41,open\n",
};
for (const [name, body] of Object.entries(edge)) await Bun.write(`${dir}edge-${name}.csv`, body);
await Bun.write(`${dir}edge-latin1.csv`, Buffer.from(header + "\xe9-1,1000,50,open\n", "latin1"));

// Every day count and every cent amount near the thresholds.
let grid = header;
for (let d = -5; d <= 400; d++) for (const a of [0, 66.66, 66.67, 80, 1000, 1234.56]) grid += `G${d}-${a},${a},${d},open\n`;
await Bun.write(`${dir}grid-days.csv`, grid);
let cents = header;
for (let c = 0; c <= 20000; c++) cents += `C${c},${(c / 100).toFixed(2)},${11 + (c % 300)},open\n`;
await Bun.write(`${dir}grid-cents.csv`, cents);

let seed = 1;
const rand = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
for (let f = 0; f < 300; f++) {
  let body = header;
  for (let r = rand(60); r > 0; r--) {
    const amount = (rand(10 ** (1 + rand(8))) / 100).toFixed(rand(4));
    body += `R${f}-${r},${amount},${rand(500) - 20},${["open", "paid", "disputed", ""][rand(4)]}\n`;
  }
  await Bun.write(`${dir}random-${String(f).padStart(3, "0")}.csv`, body);
}
