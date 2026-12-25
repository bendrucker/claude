function fixed2(x: number): string {
  if (Number.isNaN(x)) return "nan";
  if (!Number.isFinite(x)) return x > 0 ? "inf" : "-inf";
  // The only doubles exactly halfway between two hundredths are odd multiples of 1/8.
  if (!Number.isInteger(x * 8) || Number.isInteger(x * 4)) return x.toFixed(2);
  const below = Math.floor(Math.abs(x) * 100);
  const even = below % 2 === 0 ? below : below + 1;
  return `${x < 0 ? "-" : ""}${(even / 100).toFixed(2)}`;
}
const rows = (await Bun.file(import.meta.dir + "/fmt.txt").text()).trim().split("\n");
const bad = rows.filter((r) => { const [x, want] = r.split(" "); return fixed2(Number(x)) !== want; });
console.log(`formatter mismatches: ${bad.length}/${rows.length}`, bad.slice(0, 5));
