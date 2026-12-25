const d = process.argv[2]!;
const H = "id,amount,days_late,status\n";
const w = (n: string, s: string) => Bun.write(`${d}/${n}.csv`, s);
const amounts = ["0","0.01","1","8.33","8.34","33.33","66.66","66.67","66.70","67","80","95","99.99","100","310","600.00","1200.00","2450.00","123456.78","999999999.99","-500"];
const days = ["-5","0","9","10","10.5","11","39","40","41","69","70","71","99","100","101","219","220","221","250","300","310","1000"];
const st = ["open","paid","disputed","","PAID","paid "," paid"];
let i = 0;
for (const s of st) await w(`grid-${i++}`, H + amounts.flatMap(a => days.map(x => `I-${a}-${x},${a},${x},${s}`)).join("\n") + "\n");
// seeded random files
let seed = 12345; const r = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648, Math.floor(seed / 65536) % n);
for (let f = 0; f < 200; f++) await w(`rand-${f}`, H + Array.from({length: 200}, (_, k) => `R${k},${r(3) ? (r(1000000)/100).toFixed(2) : r(200)},${r(400)},${st[r(st.length)]}`).join("\n") + "\n");
// malformed
const bad: Record<string,string> = {
 empty: "", header: H, noheader: "A,100,50,open\nB,200,50,open\n", nonl: H+"A,100,50,open", crlf: (H+"A,100,50,paid\nB,100,50,open\n").replaceAll("\n","\r\n"),
 blank: H+"\n\nA,100,50,open\n\n", short: H+"A\nB,100\nC,100,50\n", long: H+"A,100,50,open,x,y\n", quoted: H+'"A","1,200.00",50,open\nB,"100",50,"paid"\n',
 junk: H+"A,abc,50,open\nB,100abc,50xyz,open\nC,$100,50,open\nD, 100 , 50 ,open\nE,\t100,\t50,open\nF,1e3,5e1,open\nG,0x64,50,open\nH,.5e3,+50,open\nI,100.,50.,open\nJ,1e,50,open\n",
 special: H+"A,inf,50,open\nB,nan,50,open\nC,+inf,50,open\nD,100,+inf,open\nE,+nan,50,open\nF,100,+nan,open\nG,-inf,50,open\nH,1e400,50,open\nI,100,1e400,open\nJ,infinity,50,open\n",
 utf8: H+"ÎNV-é-€,100,50,open\n", bom: "﻿"+H+"A,100,50,open\n", huge: H+"A,1e22,50,open\n", spaceid: H+"  A b ,100,50,open\n%s\\n,100,50,open\n",
};
for (const [n, s] of Object.entries(bad)) await w(n, s);
await w("latin1", "");
await Bun.write(`${d}/latin1.csv`, Buffer.from(H+"\xff\xfe,100,50,open\n", "latin1"));
