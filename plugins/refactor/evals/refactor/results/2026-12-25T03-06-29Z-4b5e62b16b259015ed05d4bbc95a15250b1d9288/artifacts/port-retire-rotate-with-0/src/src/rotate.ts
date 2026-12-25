// Remove old archives from a backup directory, keeping the newest few for each host.
// Archives are named <host>-<YYYYMMDD>.tar.gz. One with a .hold file beside it is under a retention hold.
// usage: bun src/rotate.ts [--dry-run] [--keep <count>] <dir>
import { existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

const DEFAULT_KEEP = "7";
const USAGE = "usage: rotate.ts [--dry-run] [--keep <count>] <dir>";

const warn = (message: string) => console.error(`rotate.ts: ${message}`);

// Not strict, so that a count such as -1 is read as the value of --keep.
const { values, positionals, tokens } = parseArgs({
  allowPositionals: true,
  strict: false,
  tokens: true,
  options: {
    keep: { type: "string", short: "k" },
    "dry-run": { type: "boolean", short: "n" },
  },
});
const badOption = tokens.some(
  (token) =>
    token.kind === "option" &&
    !(token.name === "dry-run" || (token.name === "keep" && token.value !== undefined)),
);
if (badOption) {
  console.error(USAGE);
  process.exit(64);
}
const [dir] = positionals;
if (!dir) {
  console.error(USAGE);
  process.exit(1);
}

if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) {
  warn(`no such directory: ${dir}`);
  process.exit(0);
}

// An empty count means the default. Zero, a negative or a non-number removes nothing.
const count = String(values.keep || DEFAULT_KEEP);
if (!/^\s*[+-]?\d+\s*$/.test(count)) {
  warn(`not a count: ${count}`);
  process.exit(0);
}
const keep = Number(count);
if (keep <= 0) process.exit(0);

const archives = readdirSync(dir).flatMap((name) => {
  const host = name.match(/^(.+)-\d{8}\.tar\.gz$/)?.[1];
  return host && !name.startsWith(".") ? [{ host, name }] : [];
});
const byHost = Map.groupBy(archives, (archive) => archive.host);
for (const host of [...byHost.keys()].sort()) {
  const newestFirst = byHost.get(host)!.map((archive) => archive.name).sort().reverse();
  for (const name of newestFirst.slice(keep)) {
    if (existsSync(join(dir, `${name}.hold`))) continue;
    if (!values["dry-run"]) rmSync(join(dir, name));
    console.log(`removed ${name}`);
  }
}
