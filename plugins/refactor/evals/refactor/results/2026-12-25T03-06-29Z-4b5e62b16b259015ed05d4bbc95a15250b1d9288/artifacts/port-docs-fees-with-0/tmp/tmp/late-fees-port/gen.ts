// Writes boundary, malformed, and random invoice files for diffing old vs new.
import { writeFileSync } from "node:fs";
const dir = `${import.meta.dir}/inputs`;
const head = "id,amount,days_late,status\n";
const put = (name: string, body: string) => writeFileSync(`${dir}/${name}.csv`, body);

const amounts = ["0", "-50", "1", "66.66", "66.67", "66.74", "67", "80", "95.55", "100", "333.33", "1200", "2450.10", "999999.99"];
const days = ["0", "9", "10", "11", "39", "40", "41", "69", "70", "219", "220", "221", "250", "280", "310", "10000"];
const statuses = ["open", "paid", "disputed", "", "Paid", " paid"];
let rows = "", i = 0;
for (const a of amounts) for (const d of days) for (const s of statuses) rows += `B-${i++},${a},${d},${s}\n`;
put("boundaries", head + rows);

const odd = ["", "abc", "12abc", " 100", "100 ", "+100", ".5e3", "1e3", "1e", "0x1A", "1,000", '"100"', "$100", "inf", "nan", "100.", "\t45", "--5"];
put("odd-amounts", head + odd.map((v, n) => `A-${n},${v},45,open\n`).join(""));
put("odd-days", head + odd.map((v, n) => `D-${n},500,${v},open\n`).join(""));
put("crlf", "id,amount,days_late,status\r\nC-1,500,45,paid\r\nC-2,500,45,open\r\n");
put("no-final-newline", head + "N-1,500,45,open");
put("short-and-blank", head + "\nS-1\nS-2,500\nS-3,500,45\n\n");
put("extra-fields", head + "E-1,500,45,open,x,y\nE-2,500,45,paid,x\n");
put("empty", "");
put("header-only", head);
put("no-header", "H-1,500,45,open\nH-2,500,45,open\n");
writeFileSync(`${dir}/bytes.csv`, Buffer.from(head + "caf\xe9-\xc3\xa9,500,45,open\n", "latin1"));

let seed = 1;
const rand = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
for (let f = 0; f < 200; f++) {
  let body = head;
  for (let r = 0; r < 200; r++)
    body += `R-${f}-${r},${(rand(rand(2) ? 20000 : 10000000) / 100).toFixed(2)},${rand(400)},${statuses[rand(3)]}\n`;
  put(`random-${f}`, body);
}

const extreme = ["+inf", "-inf", "+nan", "-nan", "1e15", "7e15", "1e20", "1e22", "1e300", "1e400", "-1e400", "9007199254740993"];
extreme.forEach((v, n) => {
  put(`extreme-amount-${n}`, head + `X-1,${v},45,open\n`);
  put(`extreme-days-${n}`, head + `X-1,500,${v},open\n`);
});
