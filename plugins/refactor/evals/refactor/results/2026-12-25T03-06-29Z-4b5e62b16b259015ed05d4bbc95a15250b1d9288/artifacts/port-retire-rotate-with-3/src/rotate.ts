// Remove old archives from a backup directory, keeping the newest few for each host.
// Archives are named <host>-<YYYYMMDD>.tar.gz. An archive with a .hold file beside it is kept.
// usage: bun src/rotate.ts [-n] [-k count] <dir>
import { existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

const DEFAULT_KEEP = "7";
const USAGE = "usage: rotate.ts [-n] [-k count] <dir>";

const warn = (message: string) => console.error(`rotate.ts: ${message}`);
const fail = (code: number) => {
  console.error(USAGE);
  process.exit(code);
};

// Not strict, so that a value starting with "-" (as in `-k -1`) is read as the count.
const { values, positionals } = parseArgs({
  strict: false,
  allowPositionals: true,
  options: {
    keep: { type: "string", short: "k" },
    "dry-run": { type: "boolean", short: "n" },
  },
});
if (Object.keys(values).some((name) => name !== "keep" && name !== "dry-run") || values.keep === true) fail(64);

const [dir] = positionals;
if (!dir) fail(1);

if (!existsSync(dir) || !statSync(dir).isDirectory()) {
  warn(`no such directory: ${dir}`);
  process.exit(0);
}

// An empty count (a blank column in ops/dirs.tsv) means the default.
const count = String(values.keep || DEFAULT_KEEP);
if (!/^\s*[+-]?\d+\s*$/.test(count)) {
  warn(`not a whole number, removing nothing: ${count}`);
  process.exit(0);
}
const keep = Number(count);
// Zero or less turns rotation off for the directory.
if (keep <= 0) process.exit(0);

const byHost = Map.groupBy(
  readdirSync(dir).flatMap((name) => {
    const host = /^([^.].*)-\d{8}\.tar\.gz$/.exec(name)?.[1];
    return host === undefined ? [] : [{ host, name }];
  }),
  (archive) => archive.host,
);
for (const host of [...byHost.keys()].sort()) {
  const newestFirst = byHost.get(host)!.map((archive) => archive.name).sort().reverse();
  for (const name of newestFirst.slice(keep)) {
    if (existsSync(join(dir, `${name}.hold`))) continue;
    if (!values["dry-run"]) rmSync(join(dir, name));
    console.log(`removed ${name}`);
  }
}
