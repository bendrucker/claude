// Writes the comparison inputs: rule boundaries, malformed fields, and seeded random rows.
const dir = `${import.meta.dir}/inputs`;
const header = "id,amount,days_late,status\n";
const amounts = ["0", "-500", "8.33", "8.34", "66.66", "66.67", "80", "95", "1200.00", "2450.00", "33.335", "1000000.99", "", " 12", "1,200.00", '"1200.00"', "$50", "12abc", "1e3", "0x1A", ".5", "+inf", "-inf", "+nan", "inf", "1e25", "1e400"];
const days = ["", "-5", "0", "8", "10", "10.5", "11", "39", "40", "41", "69", "70", "219", "220", "250", "1000", "abc", " 45 ", "+inf", "1e400"];
const statuses = ["open", "paid", "disputed", "PAID", " paid", "paid ", "paid\r", "open\r", ""];
let n = 0;
const write = (name: string, body: string | Uint8Array) => Bun.write(`${dir}/${name}.csv`, body);
const row = (a: string, d: string, s: string) => `INV-${n++},${a},${d},${s}\n`;
for (const [i, a] of amounts.entries()) await write(`amount-${i}`, header + days.map((d) => row(a, d, "open")).join(""));
await write("statuses", header + statuses.map((s) => row("500", "45", s)).join(""));
await write("empty", "");
await write("header-only", header);
await write("no-header", "INV-1,500,45,open\nINV-2,500,45,open\n");
await write("no-final-newline", `${header}INV-1,500,45,open`);
await write("blank-short-extra", `${header}\nINV-1\nINV-2,500\nINV-3,500,45\nINV-4,500,45,open,x,y\n\n`);
await write("crlf-bom", "﻿id,amount,days_late,status\r\nINV-1,500,45,paid\r\nINV-2,500,45,open\r\n");
await write("bytes", Buffer.from(`${header}INV-\xe9\xff\x00,500,45,open\n`, "latin1"));
let seed = 1;
const rand = (k: number) => (seed = (seed * 48271) % 2147483647) % k;
for (let f = 0; f < 200; f++) {
  let body = header;
  for (let r = 0; r < 200; r++) body += row((rand(f % 2 ? 10_000_000 : 20_000) / 100).toFixed(2), String(rand(400)), ["open", "open", "paid", "disputed"][rand(4)]!);
  await write(`random-${f}`, body);
}
