// Remove old archives from a backup directory, keeping the newest few for each host.
// Archives are named <host>-<YYYYMMDD>.tar.gz. An archive with a .hold file beside it is kept.
// usage: bun src/rotate.ts [--dry-run] [--keep <count>] <dir>
import { existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

const DEFAULT_KEEP = 7;
const ARCHIVE = /-\d{8}\.tar\.gz$/;
const usage = "usage: rotate [--dry-run] [--keep <count>] <dir>";

function parseCli() {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        keep: { type: "string", short: "k" },
        "dry-run": { type: "boolean", short: "n", default: false },
      },
    });
  } catch (error) {
    console.error(`rotate.ts: ${(error as Error).message}`);
    process.exit(64);
  }
}

const { values, positionals } = parseCli();
const [dir] = positionals;
if (!dir) {
  console.error(usage);
  process.exit(1);
}

if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) {
  console.error(`rotate.ts: no such directory: ${dir}`);
  process.exit(0);
}

// An empty count means the default: ops/dirs.tsv can leave it blank.
// Anything that is not a positive integer removes nothing.
const count = values.keep || String(DEFAULT_KEEP);
if (!/^\s*[+-]?\d+\s*$/.test(count)) {
  console.error(`rotate.ts: not an integer: ${count}`);
  process.exit(0);
}
const keep = Number(count);
if (keep <= 0) process.exit(0);

// Hidden files and names with no host are not archives.
const archives = readdirSync(dir).filter((name) => !name.startsWith(".") && name.search(ARCHIVE) > 0);
const byHost = Map.groupBy(archives, (name) => name.replace(ARCHIVE, ""));
for (const host of [...byHost.keys()].toSorted()) {
  // Names within a host differ only by date, so reverse name order is newest first.
  for (const name of byHost.get(host)!.toSorted().toReversed().slice(keep)) {
    const path = join(dir, name);
    if (existsSync(`${path}.hold`)) continue;
    if (!values["dry-run"]) rmSync(path);
    console.log(`removed ${name}`);
  }
}
