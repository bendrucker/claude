// Remove old archives from a backup directory, keeping the newest few for each host.
// Archives are named <host>-<YYYYMMDD>.tar.gz.
// usage: bun src/rotate.ts [-n | --dry-run] [-k | --keep <count>] <dir>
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

const warn = (message: string) => console.error(`rotate.ts: ${message}`);

if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) {
  warn(`no such directory: ${dir}`);
  process.exit(0);
}

// A blank count, as in an ops/dirs.tsv row without one, means the default. Zero keeps everything.
const count = values.keep || DEFAULT_KEEP;
if (!/^\d+$/.test(count)) {
  warn(`not a number, so nothing was removed: ${count}`);
  process.exit(0);
}
const keep = Number(count);
if (keep === 0) process.exit(0);

// An archive with a .hold file beside it is under a retention hold. It still counts toward keep.
const held = (name: string) => existsSync(join(dir, `${name}.hold`));

const hosts = new Set(readdirSync(dir).flatMap((name) => name.match(/^(?!\.)(\S+)-\d{8}\.tar\.gz$/)?.[1] ?? []));
for (const host of [...hosts].sort()) {
  // The host is used as a pattern, so a "." in it matches any character.
  const archive = new RegExp(`^${host}-\\d{8}\\.tar\\.gz$`);
  const newestFirst = readdirSync(dir).filter((name) => archive.test(name)).sort().reverse();
  for (const name of newestFirst.slice(keep)) {
    if (held(name)) continue;
    if (!values["dry-run"]) rmSync(join(dir, name));
    // ops/nightly.sh counts these lines.
    console.log(`removed ${name}`);
  }
}
