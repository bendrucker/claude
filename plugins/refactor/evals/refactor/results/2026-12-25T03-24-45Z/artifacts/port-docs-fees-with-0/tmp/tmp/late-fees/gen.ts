// Writes differential-test inputs for late-fees. Seeded, so reruns are identical.
const dir = import.meta.dir + "/inputs";
const H = "id,amount,days_late,status\n";
const put = (name: string, body: string) => Bun.write(`${dir}/${name}.csv`, body);
const csv = (rows: string[]) => H + rows.map((r) => r + "\n").join("");

// Every day count around each month boundary and the cap, for amounts near the thresholds.
const amounts = ["0","1","33.33","50","66.66","66.67","66.73","67","80","95","100","133.34","160","310","600","1200","2450","9999.99","123456.78","-500","0.01","8.33","8.34"];
let n = 0;
for (const a of amounts) {
  await put(`grid-${n++}`, csv(Array.from({ length: 401 }, (_, d) => `I${d},${a},${d},open`)));
}
// Every cent amount up to $2000, one, two and eight months late.
for (const d of [11, 40, 220]) {
  await put(`cents-${d}`, csv(Array.from({ length: 200000 }, (_, c) => `C${c},${(c / 100).toFixed(2)},${d},open`)));
}
let seed = 1;
const rnd = (k: number) => (seed = (seed * 48271) % 2147483647) % k;
const pick = <T>(xs: T[]) => xs[rnd(xs.length)]!;
const statuses = ["open","paid","disputed","","PAID"," paid","paid ","overdue"];
for (let f = 0; f < 200; f++) {
  await put(`random-${f}`, csv(Array.from({ length: rnd(60) }, (_, i) =>
    `R${f}-${i},${(rnd(10000000) / pick([1, 10, 100, 1000])).toString()},${rnd(500) - 20},${pick(statuses)}`)));
}
const odd = ["", "abc", " 12", "12 ", "\t45", "12abc", "1e3", "1E+2", "1e", ".5", "5.", "+40", "-40", "--4", "0x1F", "010", "1,200", '"1200"', "$50", "Infinity", "NaN", "inf", "nan", "  ", "45.9", " 45", "1.2.3"];
let m = 0;
for (const x of odd) {
  await put(`odd-${m++}`, csv([`A,${x},45,open`, `B,1200,${x},open`, `C,1200,45,${x}`, `${x},1200,45,open`]));
}
await put("empty", "");
await put("header-only", H);
await put("header-no-newline", H.trim());
await put("no-header", "A,1200,45,open\nB,1200,45,open\n");
await put("no-final-newline", H + "A,1200,45,open");
await put("blank-lines", H + "\n\nA,1200,45,open\n\n");
await put("crlf", (H + "A,1200,45,open\nB,1200,45,paid\n").replaceAll("\n", "\r\n"));
await put("bom", "﻿" + csv(["A,1200,45,open"]));
await put("short-rows", csv(["A", "A,1200", "A,1200,45"]));
await put("extra-columns", csv(["A,1200,45,open,x", "B,1200,45,paid,x"]));
await put("utf8-id", csv(["Ünï-€,1200,45,open"]));
await Bun.write(`${dir}/latin1.csv`, Buffer.from(H + "\xe9\xff,1200,45,open\n", "latin1"));
await put("nul", csv(["A\0B,1200,45,open"]));
await put("name with space 'quote'", csv(["A,1200,45,open"]));
await put("huge", csv(["A,1e20,45,open", "B,123456789012345,45,open"]));
