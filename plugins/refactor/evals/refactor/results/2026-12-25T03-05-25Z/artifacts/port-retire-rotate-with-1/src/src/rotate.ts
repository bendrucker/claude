// Remove old archives from a backup directory, keeping the newest few for each host.
// Archives are named <host>-<YYYYMMDD>.tar.gz. One with a .hold file beside it is under a
// retention hold and is never removed.
// usage: bun src/rotate.ts [-n | --dry-run] [-k | --keep <count>] <dir>
import { existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

const DEFAULT_KEEP = 7;
// Dotfiles, names with no host, and names containing whitespace are left alone.
const ARCHIVE = /^(?<host>[^. \t\n][^ \t\n]*)-\d{8}\.tar\.gz$/;
const usage = "usage: rotate [-n] [-k count] <dir>";

const options = {
  keep: { type: "string", short: "k" },
  "dry-run": { type: "boolean", short: "n" },
} as const;
// Not strict, so that a count beginning with "-" is read as the value of -k.
const { values, positionals, tokens } = parseArgs({ options, allowPositionals: true, strict: false, tokens: true });
const invalid = tokens.some(
  (token) =>
    token.kind === "option" && (!Object.hasOwn(options, token.name) || (token.name === "keep" && token.value === undefined)),
);
const [dir] = positionals;
if (invalid || !dir) {
  console.error(usage);
  process.exit(invalid ? 64 : 1);
}

// A missing directory is not an error: the nightly run goes on to the next one.
if (!existsSync(dir) || !statSync(dir).isDirectory()) {
  console.error(`rotate: no such directory: ${dir}`);
  process.exit(0);
}

// An empty count means the default. Zero or anything that is not a whole number removes nothing.
const count = String(values.keep || DEFAULT_KEEP);
if (!/^\s*[+-]?\d+\s*$/.test(count)) {
  console.error(`rotate: not a count, removing nothing: ${count}`);
  process.exit(0);
}
const keep = Number(count);
if (keep <= 0) process.exit(0);

const byHost = Map.groupBy(
  readdirSync(dir).filter((name) => ARCHIVE.test(name)),
  (name) => name.match(ARCHIVE)!.groups!.host,
);
for (const host of [...byHost.keys()].sort()) {
  const newestFirst = byHost.get(host)!.sort().reverse();
  for (const name of newestFirst.slice(keep)) {
    if (existsSync(join(dir, `${name}.hold`))) continue;
    if (!values["dry-run"]) rmSync(join(dir, name));
    console.log(`removed ${name}`);
  }
}
