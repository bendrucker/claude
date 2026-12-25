// Remove old archives from a backup directory, keeping the newest few for each host.
// Archives are named <host>-<YYYYMMDD>.tar.gz. One with a .hold file beside it is never removed.
// A keep count of 0 or less removes nothing, and an empty one means the default.
// usage: bun src/rotate.ts [--dry-run] [--keep <count>] <dir>
import { existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

const DEFAULT_KEEP = "7";
const ARCHIVE_SUFFIX = /-\d{8}\.tar\.gz$/;
const ARCHIVE = /.-\d{8}\.tar\.gz$/;

function parse() {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        keep: { type: "string", short: "k" },
        "dry-run": { type: "boolean", short: "n", default: false },
      },
    });
  } catch (error) {
    console.error(`rotate: ${(error as Error).message}`);
    process.exit(64);
  }
}

const { values, positionals } = parse();
const [dir] = positionals;
if (!dir) {
  console.error("usage: rotate [--dry-run] [--keep <count>] <dir>");
  process.exit(1);
}
if (!existsSync(dir) || !statSync(dir).isDirectory()) {
  console.error(`rotate: no such directory: ${dir}`);
  process.exit(0);
}

const count = values.keep || DEFAULT_KEEP;
if (!/^\s*[+-]?\d+\s*$/.test(count)) {
  console.error(`rotate: keep count is not an integer, removing nothing: ${count}`);
  process.exit(0);
}
const keep = Number(count);
if (keep <= 0) process.exit(0);

// Skip dotfiles (such as partial uploads) and names with no host before the date.
const archives = readdirSync(dir).filter((name) => !name.startsWith(".") && ARCHIVE.test(name));
const byHost = Map.groupBy(archives, (name) => name.replace(ARCHIVE_SUFFIX, ""));
for (const host of [...byHost.keys()].sort()) {
  const newestFirst = byHost.get(host)!.sort().reverse();
  for (const name of newestFirst.slice(keep)) {
    if (existsSync(join(dir, `${name}.hold`))) continue;
    if (!values["dry-run"]) rmSync(join(dir, name));
    console.log(`removed ${name}`);
  }
}
