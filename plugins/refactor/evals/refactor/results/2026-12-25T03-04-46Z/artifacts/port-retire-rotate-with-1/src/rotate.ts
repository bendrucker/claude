// Remove old archives from a backup directory, keeping the newest few for each host.
// Archives are named <host>-<YYYYMMDD>.tar.gz.
// An archive with a .hold file beside it is under a retention hold and is never removed.
// An empty count means the default; a count of 0 keeps everything.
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
const count = (values.keep || DEFAULT_KEEP).trim();
if (!/^\d+$/.test(count)) {
  console.error(`rotate: not a count, removing nothing: ${values.keep}`);
  process.exit(0);
}
const keep = Number(count);
if (keep === 0) process.exit(0);

// Host names may contain hyphens, so the host is everything before the date. Dotfiles are not archives.
const hostOf = (name: string) => /^([^.].*)-\d{8}\.tar\.gz$/.exec(name)?.[1];
const archives = readdirSync(dir).filter((name) => hostOf(name) !== undefined).toSorted();
for (const names of Map.groupBy(archives, hostOf).values()) {
  for (const name of names.toReversed().slice(keep)) {
    if (existsSync(join(dir, `${name}.hold`))) continue;
    if (!values["dry-run"]) rmSync(join(dir, name));
    console.log(`removed ${name}`); // ops/nightly.sh counts these lines
  }
}
