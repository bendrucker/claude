// Writes the differential inputs for bin/shipping vs src/shipping.ts.
import { mkdirSync, writeFileSync, copyFileSync } from "node:fs";
const dir = `${import.meta.dirname}/inputs`;
mkdirSync(`${dir}/a-directory`, { recursive: true });
const H = "id,grams,zone,subtotal,address\n";
const save = (name: string, body: string) => writeFileSync(`${dir}/${name}`, body, "latin1");
copyFileSync("data/orders.csv", `${dir}/orders.csv`);

const zones = ["A", "B", "C", "D", "a", "", " A", "__proto__", "constructor"];
const grams = ["0", "1", "99", "100", "999", "1000", "1099", "1099.9", "1100", "1999", "2000", "2099", "2100", "-1", "-5000", "", "abc", "1500g", " 2500 ", "2e3", "0x900", "+inf", "-inf", "+nan", "-nan", "inf", "nan", "+inf x", "1e30", "1e300", "1e400", "9007199254740993", "123456789012345678"];
const subtotals = ["0", "74.99", "75", "75.00", "75.0000001", "75.01", "76", "-80", "", " ", " 80 ", "80x", "8", "100d", "abc", "N/A", "$80", "0x50", "8e1", "1e", ".", "+inf", "-inf", "+nan", "-nan", "inf", "nan", "+infinity", "+inf5", "80\v", "80\r", "\xc2\xa080", "1,000"];
const addresses = ["standard", "remote", "Remote", "remote ", "", "remote\r"];
let n = 0;
const rows = (list: string[][]) => H + list.map((r) => r.join(",")).join("\n") + "\n";
save("grams.csv", rows(grams.flatMap((g) => zones.slice(0, 4).flatMap((z) => ["standard", "remote"].map((a) => [`g${n++}`, g, z, "10", a])))));
save("subtotals.csv", rows(subtotals.flatMap((s) => zones.slice(0, 4).map((z) => [`s${n++}`, "1500", z, s, "remote"]))));
save("zones.csv", rows(zones.flatMap((z) => addresses.map((a) => [`z${n++}`, "1500", z, "80", a]))));
save("crlf.csv", "id,grams,zone,subtotal,address\r\nS-1,800,A,20.00,remote\r\nS-2,800,A,80\r\n");
save("shapes.csv", H + "\n,\nx\nx,100\nx,100,A\nx,100,A,80\nx,100,A,1,remote,extra\n\"q,1\",100,A,1,remote\n\n");
save("bytes.csv", "\xef\xbb\xbfh\ncaf\xc3\xa9,1,A,1,remote\n\xff\xfe,1,B,1,remote\nnul\0id,1,A,1,remote\n");
save("no-newline.csv", H + "S-1,800,A,20,remote");
save("header-only.csv", H);
save("empty.csv", "");
save("newline-only.csv", "\n");
save("no-header.csv", "S-1,800,A,20,standard\nS-2,800,A,20,standard\n");

let seed = 1;
const rand = (k: number) => (seed = (seed * 48271) % 2147483647) % k;
const pick = <T>(a: T[]) => a[rand(a.length)]!;
const chars = [..."0123456789+-.eEinfax \t\r$"];
const junk = () => Array.from({ length: rand(7) }, () => pick(chars)).join("");
for (let f = 0; f < 40; f++) {
  save(`random-${f}.csv`, rows(Array.from({ length: 1000 }, (_, i) => [
    `r${i}`,
    rand(3) === 0 ? junk() : String(rand(rand(5) === 0 ? 2e9 : 12000)),
    pick(["A", "B", "C", "X"]),
    rand(3) === 0 ? junk() : (rand(15000) / 100).toFixed(2),
    pick(addresses),
  ])));
}
