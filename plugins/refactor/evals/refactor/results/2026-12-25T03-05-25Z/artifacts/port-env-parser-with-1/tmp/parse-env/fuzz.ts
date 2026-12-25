// Generated single- and two-line inputs; one example per distinct divergence shape.
import { parse as oldParse } from "./old";
import { parse as newParse } from "../../src/env";

const values = ["", "x", "#c", "a #c", "a#b", "a\\nb", "${A}", "${NOPE}", '"q"', "'q'", '"${A}"', "'${A}'", '"a\\nb"', '"#h"', "`t`",
  '"open', "'open", "'${A}", '"', "'", '""', "''", '"a" # c', "'a' # c", '"a"b"', "'a'b'", '"a" b', "a=b", '  "s"  ', '" s "', "a b", " n ", 'a"b', "it's", "'a\"", "`"];
const heads = ["K=", "K = ", "export K=", "export\tK=", "  K=", "A=", "#K=", "K", "=", "K.d-e=", "my key=", "K#=", "export=", " K="];
let total = 0;
const diffs: { input: string; old: unknown; new: unknown }[] = [];
for (const head of heads) for (const value of values) for (const prefix of ["", "A=1\n", "K=first\n"]) {
  const input = prefix + head + value;
  total++;
  const [o, n] = [oldParse(input), newParse(input)].map((r) => JSON.stringify(Object.entries(r).sort()));
  if (o !== n) diffs.push({ input, old: o, new: n });
}
console.log(`${total - diffs.length}/${total} generated inputs match`);
const byValue = new Map<string, (typeof diffs)[number]>();
const byHead = new Map<string, number>();
for (const d of diffs) {
  const line = d.input.split("\n").at(-1)!;
  const head = heads.filter((h) => line.startsWith(h)).sort((a, b) => b.length - a.length)[0]!;
  byHead.set(head, (byHead.get(head) ?? 0) + 1);
  if (head === "K=") byValue.set(line, d);
}
console.log("by head", JSON.stringify([...byHead]));
for (const d of byValue.values()) console.log(JSON.stringify(d.input), "old", d.old, "new", d.new);

const rows = { "text after closing quote": 0, "non-breaking space kept": 0, "invalid name dropped": 0, unclassified: 0 };
for (const d of diffs) {
  const line = d.input.split("\n").at(-1)!;
  if (/^(=|my key=|K#=)/.test(line)) rows["invalid name dropped"]++;
  else if (line.includes(" ")) rows["non-breaking space kept"]++;
  else if (/=\s*(["']).*\1.+$/.test(line.trim())) rows["text after closing quote"]++;
  else rows.unclassified++, console.log("unclassified", JSON.stringify(d));
}
console.log(rows);
