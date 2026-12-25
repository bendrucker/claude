// Remove old archives from a backup directory, keeping the newest few for each host.
// Archives are named <host>-<YYYYMMDD>.tar.gz. An archive with a .hold file beside it is
// under a retention hold and is never removed. A keep count of 0 removes nothing.
// usage: bun src/rotate.ts [--dry-run] [--keep <count>] <dir>
import { existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

const DEFAULT_KEEP = "7";
const usage = (): never => {
  console.error("usage: rotate [--dry-run] [--keep <count>] <dir>");
  process.exit(64);
};

const parse = () => {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        keep: { type: "string", short: "k" },
        "dry-run": { type: "boolean", short: "n", default: false },
      },
    });
  } catch {
    return usage();
  }
};
const { values, positionals } = parse();
const [dir] = positionals;
if (!dir) usage();

if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) {
  console.error(`rotate: no such directory: ${dir}`);
  process.exit(0);
}

// A blank count (an empty column in ops/dirs.tsv) means the default. Anything that is not a
// positive whole number removes nothing.
const count = values.keep || DEFAULT_KEEP;
const keep = /^\s*\+?\d+\s*$/.test(count) ? Number(count) : 0;
if (keep === 0) process.exit(0);

const byHost = Map.groupBy(
  // The host is everything before the date. Hidden files and names with whitespace are left alone.
  readdirSync(dir).filter((name) => /^(?!\.)[^ \t\n]+-\d{8}\.tar\.gz$/.test(name)),
  (name) => name.replace(/-\d{8}\.tar\.gz$/, ""),
);
for (const host of [...byHost.keys()].sort()) {
  const newestFirst = byHost.get(host)!.sort().reverse();
  for (const name of newestFirst.slice(keep)) {
    const path = join(dir, name);
    if (existsSync(`${path}.hold`)) continue;
    if (!values["dry-run"]) rmSync(path);
    console.log(`removed ${name}`);
  }
}
