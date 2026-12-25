// Remove old archives from a backup directory, keeping the newest few for each host.
// Archives are named <host>-<YYYYMMDD>.tar.gz. One with a .hold file beside it is never removed.
// usage: bun src/rotate.ts [-n | --dry-run] [-k | --keep <count>] <dir>
import { existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

const DEFAULT_KEEP = "7";

function fail(message: string, code: number): never {
  console.error(message);
  process.exit(code);
}
const warn = (message: string) => console.error(`rotate.ts: ${message}`);
const usage = "usage: rotate [--dry-run] [--keep <count>] <dir>";

const args = Bun.argv.slice(2);
const { tokens } = parseArgs({
  args,
  strict: false,
  tokens: true,
  options: {
    keep: { type: "string", short: "k" },
    "dry-run": { type: "boolean", short: "n" },
  },
});

// Options end at the first operand: anything after <dir> is ignored.
let keepArg = DEFAULT_KEEP;
let dryRun = false;
let dir: string | undefined;
for (const token of tokens) {
  if (token.kind !== "option") {
    dir = args[token.kind === "positional" ? token.index : token.index + 1];
    break;
  }
  if (token.name === "dry-run") dryRun = true;
  else if (token.name === "keep" && token.value !== undefined) keepArg = token.value || DEFAULT_KEEP;
  else fail(usage, 64);
}
if (!dir) fail(usage, 1);

function isDirectory(path: string) {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}
if (!isDirectory(dir)) {
  warn(`no such directory: ${dir}`);
  process.exit(0);
}

// A count that is zero, negative or not a whole number removes nothing.
const isWholeNumber = /^\s*[+-]?\d+\s*$/.test(keepArg);
if (!isWholeNumber) warn(`not a count: ${keepArg}`);
const keep = isWholeNumber ? Number(keepArg) : 0;
if (keep <= 0) process.exit(0);
// A leading zero is ambiguous (octal or decimal), so refuse it rather than guess.
if (/^\s*\+?0/.test(keepArg)) fail(`rotate.ts: count has a leading zero: ${keepArg}`, 1);

// Hidden files are not archives.
const byHost = Map.groupBy(
  readdirSync(dir).filter((name) => /^(?!\.).*-\d{8}\.tar\.gz$/.test(name)),
  (name) => name.slice(0, -"-YYYYMMDD.tar.gz".length),
);
byHost.delete("");

for (const host of [...byHost.keys()].toSorted()) {
  // Stop on a name that could not be a host, leaving its archives and those of later hosts.
  if (/[\s*?+()[\]{}|\\^$]/.test(host)) fail(`rotate.ts: unsupported host name: ${host}`, 1);

  const newestFirst = byHost.get(host)!.toSorted().toReversed();
  for (const name of newestFirst.slice(keep)) {
    const path = join(dir, name);
    if (existsSync(`${path}.hold`)) continue;
    if (!dryRun) rmSync(path);
    console.log(`removed ${name}`);
  }
}
