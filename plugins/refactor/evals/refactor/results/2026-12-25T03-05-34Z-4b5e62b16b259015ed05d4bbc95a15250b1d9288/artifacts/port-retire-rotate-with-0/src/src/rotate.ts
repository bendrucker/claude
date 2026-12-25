// Remove old archives from a backup directory, keeping the newest few for each host.
// Archives are named <host>-<YYYYMMDD>.tar.gz.
// An archive with a .hold file beside it is never removed. A count of 0 keeps everything.
// usage: bun src/rotate.ts [--dry-run] [--keep <count>] <dir>
import { existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

const DEFAULT_KEEP = "7";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    keep: { type: "string", short: "k", default: DEFAULT_KEEP },
    "dry-run": { type: "boolean", short: "n", default: false },
  },
});
const [dir] = positionals;
if (!dir) {
  console.error("usage: rotate [--dry-run] [--keep <count>] <dir>");
  process.exit(64);
}

if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) {
  console.error(`rotate: no such directory: ${dir}`);
  process.exit(0);
}

// ops/dirs.tsv may leave the count blank, which means the default. Zero means keep everything.
const keepArg = values.keep || DEFAULT_KEEP;
if (!/^\d+$/.test(keepArg)) {
  console.error(`rotate: not a count, removing nothing: ${keepArg}`);
  process.exit(0);
}
const keep = Number(keepArg);
if (keep === 0) process.exit(0);

// The host is everything before the date and may itself contain hyphens. Dotfiles and names with
// whitespace are not archives.
const hostOf = (name: string) => name.match(/^([^.\s]\S*)-\d{8}\.tar\.gz$/)?.[1];
// An archive with a .hold file beside it is under a retention hold.
const held = (name: string) => existsSync(join(dir, `${name}.hold`));

const archives = readdirSync(dir).filter((name) => hostOf(name) !== undefined);
const byHost = Map.groupBy(archives, (name) => hostOf(name)!);
for (const host of [...byHost.keys()].sort()) {
  const newestFirst = byHost.get(host)!.sort().reverse();
  for (const name of newestFirst.slice(keep)) {
    if (held(name)) continue;
    if (!values["dry-run"]) rmSync(join(dir, name));
    // ops/nightly.sh counts these lines.
    console.log(`removed ${name}`);
  }
}
