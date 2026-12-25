// Writes differential-test inputs: real data, a weight sweep, field edge cases, and random rows.
import { writeFileSync, copyFileSync } from "node:fs";
const dir = "tmp/shipping/inputs";
const header = "id,grams,zone,subtotal,address\n";
const write = (name: string, body: string) => writeFileSync(`${dir}/${name}.csv`, body, "latin1");
copyFileSync("data/orders.csv", `${dir}/real.csv`);

let n = 0;
const row = (...f: string[]) => `r${n++},${f.join(",")}\n`;

for (const zone of ["A", "B", "C", "D", ""]) {
  for (const address of ["standard", "remote"]) {
    let body = header;
    for (let g = 0; g <= 400_000; g += 100) body += row(String(g), zone, "10", address);
    for (const g of [1, 99, 101, 999, 1001, 1099, 1099.9999, 1100.0001]) body += row(String(g), zone, "10", address);
    write(`sweep-${zone || "empty"}-${address}`, body);
  }
}

const odd = ["", " ", "0", "-0", "-1500", "800g", "abc", " 1100 ", "\t80\t", "+5", ".5", "5.", "1e3", "1e", "1e+", "0x800",
  "010", "inf", "nan", "+inf", "-inf", "+nan", "-nan", "+INF", "+infx", "+nanx", "+infinity", "Infinity", "1e400", "-1e400",
  "1e20", "1e25", "9007199254740993", "75", "75.00", "75.0000000001", "75.01", "74.99", "76abc", "8", "$100", "100 USD",
  "1,000", "\"100\"", "100\r", "100\v", "100 ", "1_000", "--5", "é"];
let weights = header, subtotals = header;
for (const v of odd) for (const z of ["A", "C"]) {
  weights += row(v, z, "10", "remote");
  subtotals += row("1500", z, v, "remote");
}
write("odd-grams", weights);
write("odd-subtotals", subtotals);
write("shapes", header + "\n,\nx\nx,1\nx,1,A\nx,1,A,80\nx,1,A,10,remote,extra\nx,1,a,10,Remote\nx,1,constructor,10,remote \n\xff\x00é,1,A,1,remote\nlast,1,A,1,remote");
write("crlf", "id,grams,zone,subtotal,address\r\nx,1500,A,80,remote\r\ny,1500,C\r\nz,1500,A,80\r\n");
write("bom", "\xef\xbb\xbf" + header + "x,1,A,1,remote\n");
write("empty", "");
write("header-only", header);
write("no-header", "x,1,A,1,remote\ny,1,A,1,remote\n");

let seed = 1;
const rand = (k: number) => (seed = (seed * 48271) % 2147483647) % k;
const alphabet = "0123456789000..+-eEinfax \t\r";
const junk = () => Array.from({ length: rand(8) }, () => alphabet[rand(alphabet.length)]).join("");
for (let f = 0; f < 20; f++) {
  let body = header;
  for (let i = 0; i < 2000; i++) body += row(junk(), ["A", "B", "C", "Z"][rand(4)]!, junk(), ["standard", "remote"][rand(2)]!);
  write(`random-${f}`, body);
}
