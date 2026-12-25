// Remove old archives from a backup directory, keeping the newest few for each host.
// Archives are named <host>-<YYYYMMDD>.tar.gz. One with a .hold file beside it is under a
// retention hold and is never removed.
// usage: bun src/rotate.ts [--dry-run] [--keep <count>] <dir>
import { existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

const DEFAULT_KEEP = 7;
// Dotfiles and hosts containing whitespace are left alone.
const ARCHIVE = /^(?!\.)([^ \t\n]+)-\d{8}\.tar\.gz$/;

function usage(status = 64): never {
  console.error("usage: rotate [--dry-run] [--keep <count>] <dir>");
  process.exit(status);
}

// Not strict, so that "-k -1" reads -1 as the count. Unknown options are rejected below.
const { tokens } = parseArgs({
  strict: false,
  tokens: true,
  options: {
    keep: { type: "string", short: "k" },
    "dry-run": { type: "boolean", short: "n" },
  },
});

let count = "";
let dryRun = false;
let dir: string | undefined;
for (const token of tokens) {
  if (token.kind === "positional") dir ??= token.value;
  else if (token.kind === "option") {
    if (token.name === "keep" && token.value !== undefined) count = token.value;
    else if (token.name === "dry-run" && token.value === undefined) dryRun = true;
    else usage();
  }
}
if (!dir) usage(1);

// A missing directory or an unusable count removes nothing and still succeeds, so that one bad
// row in ops/dirs.tsv does not stop the nightly run.
if (!existsSync(dir) || !statSync(dir).isDirectory()) {
  console.error(`rotate: no such directory: ${dir}`);
  process.exit(0);
}
// An empty count means the default.
if (count !== "" && !/^\s*[+-]?\d+\s*$/.test(count)) {
  console.error(`rotate: not a count: ${count}`);
  process.exit(0);
}
const keep = count === "" ? DEFAULT_KEEP : Number(count);
if (keep <= 0) process.exit(0);

const archives = readdirSync(dir).filter((name) => ARCHIVE.test(name));
const byHost = Map.groupBy(archives, (name) => name.match(ARCHIVE)![1]);
for (const host of [...byHost.keys()].toSorted()) {
  const newestFirst = byHost.get(host)!.toSorted().reverse();
  for (const name of newestFirst.slice(keep)) {
    if (existsSync(join(dir, `${name}.hold`))) continue;
    if (!dryRun) rmSync(join(dir, name));
    console.log(`removed ${name}`);
  }
}
