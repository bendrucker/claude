// Print the shell commands that prune old snapshots from a cache directory.
// Age is measured from the newest snapshot, and the newest --keep-last are always kept.
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { camelAliases, decimal } from "../lib/cli";
import { Command, int } from "../lib/strict";

const { opts, args } = new Command("prune")
  .argument("[dir]", "data/cache")
  .option("--max-age <days>", "prune snapshots older than this", decimal, 30)
  .option("--keep-last <n>", "newest snapshots to keep", int, 3)
  .flag("--dry-run", "print the plan only")
  .parse(camelAliases(process.argv.slice(2), "--maxAge", "--keepLast", "--dryRun"));
const dir = args[0];
const files = readdirSync(dir)
  .filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))
  .toSorted();
const day = (f: string) => Date.parse(f.slice(0, 10)) / 86_400_000;
const newest = files.length ? day(files.at(-1)!) : 0;
const keep = new Set(files.slice(-opts.keepLast));
const doomed = files.filter((f) => !keep.has(f) && newest - day(f) > opts.maxAge);
if (opts.dryRun) console.log(`# dry run: ${doomed.length} of ${files.length} snapshots`);
for (const f of doomed) console.log(`${opts.dryRun ? "# " : ""}rm ${join(dir, f)}`);
