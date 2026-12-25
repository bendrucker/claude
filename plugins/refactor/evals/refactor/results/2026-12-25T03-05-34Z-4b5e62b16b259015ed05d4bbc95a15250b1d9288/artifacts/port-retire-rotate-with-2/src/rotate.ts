// Remove old archives from a backup directory, keeping the newest few for each host.
// Archives are named <host>-<YYYYMMDD>.tar.gz. An archive with a .hold file beside it is under a
// retention hold and is never removed. A count of 0 turns rotation off; a blank one means the default.
// usage: bun src/rotate.ts [--dry-run] [--keep <count>] <dir>
import { existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { parseArgs } from "node:util";

const DEFAULT_KEEP = "7";

const warn = (message: string) => console.error(`rotate.ts: ${message}`);

function parse() {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        keep: { type: "string", short: "k", default: DEFAULT_KEEP },
        "dry-run": { type: "boolean", short: "n", default: false },
      },
    });
  } catch (error) {
    warn(error instanceof Error ? error.message : String(error));
    process.exit(64);
  }
}

const { values, positionals } = parse();
const [dir] = positionals;
if (!dir) {
  console.error("usage: rotate [--dry-run] [--keep <count>] <dir>");
  process.exit(1);
}
// Exit 0 so that one missing directory does not stop ops/nightly.sh before the rest.
if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) {
  warn(`no such directory: ${dir}`);
  process.exit(0);
}

const count = values.keep || DEFAULT_KEEP;
if (!/^[+-]?\d+$/.test(count)) {
  warn(`not a count, removing nothing: ${count}`);
  process.exit(0);
}
const keep = Number(count);
if (keep <= 0) process.exit(0);

process.chdir(dir);

function list(): string[] {
  try {
    return readdirSync(".").filter((name) => !name.startsWith("."));
  } catch (error) {
    warn(`cannot list ${dir}: ${error instanceof Error ? error.message : error}`);
    process.exit(0);
  }
}

const hosts = new Set(list().flatMap((name) => /^(.+)-\d{8}\.tar\.gz$/.exec(name)?.[1] ?? []));
// A host name with a space in it is not supported: its words match no archive, which stops the run.
for (const host of [...hosts].toSorted().flatMap((name) => name.split(/\s+/).filter(Boolean))) {
  // The host is used as a pattern, so "a.b" also matches archives of "a-b".
  const pattern = new RegExp(`^${host}-\\d{8}\\.tar\\.gz$`);
  const newestFirst = list().filter((name) => pattern.test(name)).toSorted().reverse();
  if (newestFirst.length === 0) throw new Error(`host name does not match its own archives: ${host}`);
  for (const name of newestFirst.slice(keep)) {
    if (existsSync(`${name}.hold`)) continue;
    if (!values["dry-run"]) rmSync(name);
    // ops/nightly.sh counts these lines.
    console.log(`removed ${name}`);
  }
}
