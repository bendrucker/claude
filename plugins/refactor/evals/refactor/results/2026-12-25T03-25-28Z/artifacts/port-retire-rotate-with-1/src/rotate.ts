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
if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) {
  console.error(`rotate.ts: no such directory: ${dir}`);
  process.exit(0);
}

// An empty count means the default. A count of zero or less, or one that isn't a whole number,
// removes nothing.
const count = values.keep || DEFAULT_KEEP;
if (!/^[+-]?\d+$/.test(count)) {
  console.error(`rotate.ts: not a whole number, removing nothing: ${count}`);
  process.exit(0);
}
const keep = Number(count);
if (keep <= 0) process.exit(0);

// The host is everything before the date, so it can contain hyphens. Dotfiles are not archives.
const archives = readdirSync(dir).filter((name) => /^[^.].*-\d{8}\.tar\.gz$/.test(name));
const byHost = Map.groupBy(archives.toSorted(), (name) => name.slice(0, -"-YYYYMMDD.tar.gz".length));
for (const host of [...byHost.keys()].toSorted()) {
  const newestFirst = byHost.get(host)!.toReversed();
  for (const name of newestFirst.slice(keep)) {
    // An archive with a .hold file beside it is under a retention hold.
    if (existsSync(join(dir, `${name}.hold`))) continue;
    if (!values["dry-run"]) rmSync(join(dir, name));
    // ops/nightly.sh counts these lines.
    console.log(`removed ${name}`);
  }
}
