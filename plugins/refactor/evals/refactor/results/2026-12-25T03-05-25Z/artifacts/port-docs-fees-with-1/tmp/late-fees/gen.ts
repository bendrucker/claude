// Writes the differential inputs. Seeded, so reruns produce the same files.
import { writeFileSync } from "node:fs";
const dir = "tmp/late-fees/inputs";
const head = "id,amount,days_late,status\n";
const put = (name: string, body: string | Buffer) => writeFileSync(`${dir}/${name}.csv`, body);
let seed = 1;
const rand = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
const statuses = ["open", "paid", "disputed", "", "PAID", " paid"];

// Every day count against amounts around the waiver, cap and rounding edges.
const amounts = [0, 1, 8.33, 8.34, 33.33, 66.66, 66.67, 66.74, 80, 95, 100, 333.33, 666.67, 1200, 2450, 999999.99, -50];
let grid = head, i = 0;
for (const a of amounts) for (let d = -5; d <= 400; d++) grid += `G${i++},${a},${d},open\n`;
put("grid", grid);
for (let f = 0; f < 200; f++) {
  let body = head;
  for (let r = 0, n = rand(60); r < n; r++)
    body += `R${r},${rand(2) ? rand(20000) / 100 : rand(100000000) / 100},${rand(500)},${statuses[rand(6)]}\n`;
  put(`random-${f}`, body);
}
const fields = ["", "45", " 45 ", "45abc", "abc", "0x40", "1e2", "+inf", "-inf", "+nan", "inf", "nan", "1e400", "1e25", ".5e2", "\t45", "\v45", "45\r", '"45"', "1_000", "+-4", "010", "10", "10.0001", "40", "-3"];
fields.forEach((v, k) => {
  put(`amount-${k}`, `${head}A,${v},45,open\n`);
  put(`days-${k}`, `${head}B,100,${v},open\n`);
});
put("empty", "");
put("header-only", head);
put("no-final-newline", `${head}A,100,45,open`);
put("crlf", `${head}A,100,45,paid\r\nB,100,45,open\r\n`.replaceAll("\n", "\r\n").replaceAll("\r\r", "\r"));
put("blank-and-short", `${head}\n\nA\nB,100\nC,100,45\nD,100,45,open,extra\n`);
put("quoted-comma", `${head}"A,1",100,45,open\n`);
put("bom", `﻿${head}A,100,45,open\n`);
put("bytes", Buffer.from(`${head}caf\xe9\x00%s\\n,100,45,open\n`, "latin1"));
