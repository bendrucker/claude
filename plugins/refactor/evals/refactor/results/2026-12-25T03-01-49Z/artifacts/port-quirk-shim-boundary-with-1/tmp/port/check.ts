// Classify every difference: anything beyond the two reworded parser errors is "OTHER".
import { readdirSync } from "node:fs";
const tally: Record<string, number> = {};
const other: string[] = [];
const run = async (impl: string, f: string) => {
  const p = Bun.spawn(["bun", "tmp/port/one.ts", impl, f], { stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  return { out, err, code };
};
const files = readdirSync("tmp/port/inputs").map((f) => `tmp/port/inputs/${f}`);
for (let i = 0; i < files.length; i += 8)
  await Promise.all(files.slice(i, i + 8).map(async (f) => {
    const [a, b] = await Promise.all([run("tmp/port/old/bin/cell.ts", f), run("bin/cell.ts", f)]);
    let kind = "OTHER";
    if (a.code === b.code && a.out === b.out) {
      if (a.err === b.err) kind = "identical";
      else if (/^cell: unknown option .*\n$/s.test(a.err) && /^error: unknown option '.*'\n$/s.test(b.err)) kind = "unknown-option wording";
      else if (/^cell: option \S+ needs a value\n$/.test(a.err) && /^error: option '--\w+' needs a value\n$/.test(b.err)) kind = "needs-a-value wording";
    }
    tally[kind] = (tally[kind] ?? 0) + 1;
    if (kind === "OTHER") other.push(`${await Bun.file(f).text()} old=${JSON.stringify(a)} new=${JSON.stringify(b)}`);
  }));
console.log(files.length, tally);
console.log(other.slice(0, 10).join("\n"));
