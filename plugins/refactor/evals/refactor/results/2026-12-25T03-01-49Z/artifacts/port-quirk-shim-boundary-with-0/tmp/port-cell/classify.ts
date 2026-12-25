// Re-runs every mismatched case and groups it by cause and by which channels differ.
import { readFileSync } from "node:fs";
const rows = readFileSync("tmp/port-cell/out/results.jsonl", "utf8").trim().split("\n").map((l) => JSON.parse(l));
const groups: Record<string, { n: number; example: string }> = {};
for (const { input } of rows.filter((r) => !r.match)) {
  const { argv } = JSON.parse(readFileSync(input, "utf8"));
  const [a, b] = ["tmp/port-cell/old/bin/cell.ts", "bin/cell.ts"].map((impl) => Bun.spawnSync(["bun", "tmp/port-cell/wrap.ts", impl, input], { stdout: "pipe", stderr: "pipe" }));
  const differs = [a.exitCode !== b.exitCode && `exit ${a.exitCode}->${b.exitCode}`, a.stdout.toString() !== b.stdout.toString() && "stdout", a.stderr.toString() !== b.stderr.toString() && "stderr"].filter(Boolean).join(", ");
  const cause = argv.some((t: string) => /^--constructor(=|$)/.test(t)) ? "--constructor" : "other";
  const key = `${cause}: ${differs}`;
  groups[key] ??= { n: 0, example: JSON.stringify(argv) };
  groups[key].n++;
  if (cause === "other" && groups[key].n === 1) console.log("OLD:", a.stderr.toString(), "NEW:", b.stderr.toString());
}
console.log(groups);
