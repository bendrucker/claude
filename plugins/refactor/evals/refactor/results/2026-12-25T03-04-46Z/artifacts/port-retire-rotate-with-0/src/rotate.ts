// Remove old archives from a backup directory, keeping the newest few for each host.
// Archives are named <host>-<YYYYMMDD>.tar.gz.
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

const warn = (message: string) => console.error(`rotate: ${message}`);

if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) {
  warn(`no such directory: ${dir}`);
  process.exit(0);
}

// An empty count, as in an ops/dirs.tsv row without one, means the default. Zero keeps everything.
const count = values.keep || DEFAULT_KEEP;
if (!/^\d+$/.test(count)) {
  warn(`not a count, removing nothing: ${count}`);
  process.exit(0);
}
const keep = Number(count);
if (keep === 0) process.exit(0);

// A host may contain hyphens. Hidden files and names with whitespace are not archives.
const ARCHIVE = /^([^.\s]\S*)-\d{8}\.tar\.gz$/;
const archives = readdirSync(dir).filter((name) => ARCHIVE.test(name));
const byHost = Map.groupBy(archives, (name) => name.replace(ARCHIVE, "$1"));
for (const host of [...byHost.keys()].toSorted()) {
  const newestFirst = byHost.get(host)!.toSorted().toReversed();
  for (const name of newestFirst.slice(keep)) {
    // An archive with a .hold file beside it is under a retention hold.
    if (existsSync(join(dir, `${name}.hold`))) continue;
    if (!values["dry-run"]) rmSync(join(dir, name));
    // ops/nightly.sh counts these lines.
    console.log(`removed ${name}`);
  }
}
