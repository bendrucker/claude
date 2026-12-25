// Remove old archives from a backup directory, keeping the newest few for each host.
// Archives are named <host>-<YYYYMMDD>.tar.gz. An archive with a .hold file beside it is under a
// retention hold and is never removed. A count of 0 keeps everything; an empty one means the default.
// ops/nightly.sh counts the "removed" lines.
// usage: bun src/rotate.ts [--dry-run] [--keep <count>] <dir>
import { existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

const DEFAULT_KEEP = "7";
const ARCHIVE = /^(?!\.)(\S+)-\d{8}\.tar\.gz$/;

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
if (!/^[+-]?\d+$/.test(count)) {
  console.error(`rotate: not a count, removing nothing: ${values.keep}`);
  process.exit(0);
}
const keep = Number(count);
if (keep <= 0) process.exit(0);

const archives = readdirSync(dir).filter((name) => ARCHIVE.test(name));
const byHost = Map.groupBy(archives, (name) => name.replace(ARCHIVE, "$1"));
for (const host of [...byHost.keys()].toSorted()) {
  const newestFirst = byHost.get(host)!.toSorted().toReversed();
  for (const name of newestFirst.slice(keep)) {
    const path = join(dir, name);
    if (existsSync(`${path}.hold`)) continue;
    if (!values["dry-run"]) rmSync(path);
    console.log(`removed ${name}`);
  }
}
