// Remove old archives from a backup directory, keeping the newest few for each host.
// Archives are named <host>-<YYYYMMDD>.tar.gz. An archive with a .hold file beside it is under a
// retention hold and is never removed. A keep count of 0 or less, or one that is not an integer,
// removes nothing.
// usage: bun src/rotate.ts [--dry-run] [--keep <count>] <dir>
import { existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

const DEFAULT_KEEP = "7";
const USAGE = "usage: rotate [--dry-run] [--keep <count>] <dir>";

function fail(message: string): never {
  console.error(message);
  process.exit(64);
}

// Options end at the first operand, so a flag after <dir> is ignored.
function parseCommandLine(args: string[]) {
  const { tokens } = parseArgs({
    args,
    strict: false,
    tokens: true,
    options: { keep: { type: "string", short: "k" }, "dry-run": { type: "boolean", short: "n" } },
  });
  let keep = "";
  let dryRun = false;
  for (const token of tokens) {
    if (token.kind === "positional") return { keep, dryRun, dir: token.value };
    if (token.kind === "option-terminator") return { keep, dryRun, dir: args[token.index + 1] };
    if (token.name === "dry-run" && token.value === undefined) dryRun = true;
    else if (token.name === "keep" && token.value !== undefined) keep = token.value;
    else fail(USAGE);
  }
  return { keep, dryRun, dir: undefined };
}

const { keep: keepArg, dryRun, dir } = parseCommandLine(process.argv.slice(2));
if (!dir) {
  console.error(USAGE);
  process.exit(1);
}

// A missing directory or an unusable count is skipped with a warning, so that a batch run carries on.
function skip(reason: string): never {
  console.error(`rotate: ${reason}`);
  process.exit(0);
}

if (!existsSync(dir) || !statSync(dir).isDirectory()) skip(`no such directory: ${dir}`);
const keepText = keepArg || DEFAULT_KEEP;
if (!/^\s*[+-]?\d+\s*$/.test(keepText)) skip(`keep count is not an integer: ${keepText}`);
const keep = Number(keepText);
if (keep <= 0) process.exit(0);

// Hidden files, such as partial transfers, and names containing whitespace are not archives.
const byHost = Map.groupBy(
  readdirSync(dir).filter((name) => /^(?!\.)[^ \t\n]+-\d{8}\.tar\.gz$/.test(name)),
  (name) => name.slice(0, -"-YYYYMMDD.tar.gz".length),
);
for (const host of [...byHost.keys()].sort()) {
  const newestFirst = byHost.get(host)!.sort().reverse();
  for (const name of newestFirst.slice(keep)) {
    const path = join(dir, name);
    if (existsSync(`${path}.hold`)) continue;
    if (!dryRun) rmSync(path);
    console.log(`removed ${name}`);
  }
}
