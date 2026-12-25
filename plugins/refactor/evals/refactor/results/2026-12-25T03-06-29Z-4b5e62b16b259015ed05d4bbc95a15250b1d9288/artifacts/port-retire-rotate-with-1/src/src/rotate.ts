// Remove old archives from a backup directory, keeping the newest few for each host.
// Archives are named <host>-<YYYYMMDD>.tar.gz. An archive with a .hold file beside it is kept.
// A keep count of zero or less removes nothing, and an empty one means the default.
// usage: bun src/rotate.ts [--dry-run] [--keep <count>] <dir>
import { existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

const DEFAULT_KEEP = "7";

function parseCommandLine() {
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

const { values, positionals } = parseCommandLine();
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
  console.error(`rotate: keep count is not a whole number: ${count}`);
  process.exit(0);
}
const keep = Number(count);
if (keep <= 0) process.exit(0);

const names = readdirSync(dir).filter((name) => !name.startsWith("."));
const prefixes = new Set(names.flatMap((name) => name.match(/^(.*)-\d{8}\.tar\.gz$/)?.[1] ?? []));
// Like the shell version, split on whitespace and stop at a host that matches no archive,
// so a file name with spaces in it never leads to a removal under the wrong host.
const hosts = [...prefixes].toSorted().flatMap((prefix) => prefix.split(/[ \t\n]+/).filter(Boolean));

for (const host of hosts) {
  const newestFirst = names
    .filter((name) => name.startsWith(`${host}-`) && /^\d{8}\.tar\.gz$/.test(name.slice(host.length + 1)))
    .toSorted()
    .toReversed();
  if (newestFirst.length === 0) process.exit(1);
  for (const name of newestFirst.slice(keep)) {
    if (existsSync(join(dir, `${name}.hold`))) continue;
    if (!values["dry-run"]) rmSync(join(dir, name));
    console.log(`removed ${name}`);
  }
}
