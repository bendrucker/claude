// Writes the input files for the old/new comparison: a boundary grid, malformed rows, and seeded random orders.
import { copyFileSync, writeFileSync } from "node:fs";

const dir = `${import.meta.dirname}/inputs`;
const header = "id,grams,zone,subtotal,address";
const save = (name: string, rows: string[], eol = "\n", end = eol) =>
  writeFileSync(`${dir}/${name}.csv`, Buffer.from([header, ...rows].join(eol) + end, "latin1"));

copyFileSync(`${import.meta.dirname}/../../data/orders.csv`, `${dir}/orders.csv`);

const zones = ["A", "B", "C", "D", "", "a", " A", "toString"];
const grams = ["", "0", "1", "99", "100", "999", "1000", "1001", "1099", "1099.9", "1100", "1999", "2000", "2050", "2100", "25000", "-1", "-5000", "abc", "12kg", "1.5e3", "1e", "0x900", " 1500 ", ".5"];
const subtotals = ["", "0", "74.99", "75", "75.00", "75.01", "110", " 80 ", "$80", "N/A", "80 USD", "100 USD", "0x99", "1e2", "-80", "\xa080"];
const addresses = ["standard", "remote", "Remote", "remote ", ""];
for (const [z, zone] of zones.entries()) {
  save(`grid-${z}`, grams.flatMap((g) => subtotals.flatMap((s) => addresses.map((a) => `${g}|${s}|${a},${g},${zone},${s},${a}`))));
}

const typical = ["S-1,1100,A,75.00,remote", "S-2,1099,B,80,standard", "S-3,3000,C,20,remote"];
save("crlf", typical, "\r\n");
save("crlf-short", ["S-1,500,A,80", "S-2,500,A,75"], "\r\n");
save("no-final-newline", typical, "\n", "");
save("malformed", ["", "onlyid", "S-1,500", "S-1,500,A", "S-1,500,A,80,remote,extra", '"q,1",500,A,80,remote', "", "\xff\xe9,500,B,1,remote", "caf\xc3\xa9,500,B,1,remote", ""]);
save("header-only", []);
writeFileSync(`${dir}/empty.csv`, "");

let seed = 20240601;
const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
for (let file = 0; file < 20; file++) {
  save(`random-${file}`, Array.from({ length: 5000 }, (_, i) =>
    `R-${file}-${i},${random(file < 10 ? 50_000 : 2_000_000_000)},${"ABCX"[random(4)]},${(random(15000) / 100).toFixed(2)},${["standard", "remote"][random(2)]}`));
}
