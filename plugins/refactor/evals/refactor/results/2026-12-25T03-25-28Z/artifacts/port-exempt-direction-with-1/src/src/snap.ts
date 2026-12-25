// snap list [dir]                          snapshots, oldest first, with sizes
// snap prune [dir] [--keep n] [--dry-run]  delete all but the newest n snapshots (default 7)
import { readdirSync, statSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { Command, int } from "../lib/strict";

const [cmd, ...argv] = process.argv.slice(2);

function snapshots(dir: string): string[] {
  try {
    return readdirSync(dir)
      .filter((f) => /^\d{4}-\d{2}-\d{2}\.tar$/.test(f))
      .toSorted();
  } catch {
    console.error(`snap: cannot read ${dir}`);
    process.exit(1);
  }
}

if (cmd === "list") {
  const { args } = new Command("snap list").argument("[dir]", "snaps").parse(argv);
  const dir = args[0];
  const files = snapshots(dir);
  if (!files.length) console.log("no snapshots");
  for (const f of files) console.log(`${f}  ${statSync(join(dir, f)).size}`);
} else if (cmd === "prune") {
  // --quiet has never done anything, but ops/nightly.sh passes it, so it has to parse.
  const { opts, args } = new Command("snap prune").argument("[dir]", "snaps").option("--keep <n>", int, 7).flag("--dry-run").flag("--quiet").parse(argv);
  if (!Number.isInteger(opts.keep) || opts.keep < 1) {
    console.error("snap: --keep must be a whole number of at least 1");
    process.exit(2);
  }
  const dir = args[0];
  const files = snapshots(dir);
  const doomed = files.slice(0, Math.max(0, files.length - opts.keep));
  for (const f of doomed) {
    if (!opts.dryRun) unlinkSync(join(dir, f));
    console.log(`${opts.dryRun ? "would remove" : "removed"} ${f}`);
  }
  console.log(`kept ${files.length - doomed.length} of ${files.length}`);
} else {
  console.error("usage: snap list [dir] | snap prune [dir] [--keep n] [--dry-run]");
  process.exit(2);
}
