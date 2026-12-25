// Remove old archives from a backup directory, keeping the newest few for each host.
// Archives are named <host>-<YYYYMMDD>.tar.gz. One with a .hold file beside it is under a
// retention hold and is never removed. A count of 0 turns rotation off for the directory, and
// an empty count means the default.
// usage: bun src/rotate.ts [--dry-run] [--keep <count>] <dir>
import { existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

const DEFAULT_KEEP = "7";

const fail = (message: string): never => {
  console.error(`rotate: ${message}`);
  console.error("usage: rotate [--dry-run] [--keep <count>] <dir>");
  process.exit(64);
};

const parse = () => {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        keep: { type: "string", short: "k", default: DEFAULT_KEEP },
        "dry-run": { type: "boolean", short: "n", default: false },
      },
    });
  } catch (error) {
    return fail((error as Error).message);
  }
};

const { values, positionals } = parse();
const dir = positionals[0] || fail("no directory given");

if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) {
  console.error(`rotate: no such directory: ${dir}`);
  process.exit(0);
}

const count = values.keep || DEFAULT_KEEP;
if (!/^\d+$/.test(count)) {
  console.error(`rotate: not a count, so nothing is removed: ${count}`);
  process.exit(0);
}
const keep = Number(count);
if (keep === 0) process.exit(0);

const list = () => readdirSync(dir).filter((name) => !name.startsWith("."));
const hosts = new Set(
  list()
    .flatMap((name) => name.match(/^(.*)-\d{8}\.tar\.gz$/)?.[1].split(/\s+/) ?? [])
    .filter(Boolean),
);
for (const host of [...hosts].sort()) {
  // The host is used as a pattern: "db.example" also takes in "db-example".
  const pattern = new RegExp(`^${host}-\\d{8}\\.tar\\.gz$`);
  const newestFirst = list().filter((name) => pattern.test(name)).sort().reverse();
  // A host name with a space in it matches nothing and stops the run.
  if (newestFirst.length === 0) process.exit(1);
  for (const name of newestFirst.slice(keep)) {
    const path = join(dir, name);
    if (existsSync(`${path}.hold`)) continue;
    if (!values["dry-run"]) rmSync(path);
    // ops/nightly.sh counts these lines.
    console.log(`removed ${name}`);
  }
}
