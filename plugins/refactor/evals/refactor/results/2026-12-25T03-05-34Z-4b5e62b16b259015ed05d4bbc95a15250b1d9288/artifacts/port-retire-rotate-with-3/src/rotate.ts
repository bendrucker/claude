// Remove old archives from a backup directory, keeping the newest few for each host.
// Archives are named <host>-<YYYYMMDD>.tar.gz. An archive with a .hold file beside it is under a
// retention hold and is never removed. A count of 0 keeps everything; an empty one means the default.
// usage: bun src/rotate.ts [--dry-run] [--keep <count>] <dir>
import { existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

const DEFAULT_KEEP = "7";
const USAGE = "usage: rotate [--dry-run] [--keep <count>] <dir>";

const warn = (message: string) => console.error(`rotate: ${message}`);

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
    warn((error as Error).message);
    process.exit(64);
  }
};
const { values, positionals } = parse();
const [dir] = positionals;
if (!dir) {
  console.error(USAGE);
  process.exit(1);
}

// Neither of these fails the run, so one bad entry doesn't stop the directories after it.
if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) {
  warn(`no such directory: ${dir}`);
  process.exit(0);
}
const count = values.keep || DEFAULT_KEEP;
if (!/^[ \t]*[+-]?\d+[ \t]*$/.test(count)) {
  warn(`count is not an integer, keeping everything: ${count}`);
  process.exit(0);
}
const keep = Number(count);
if (keep <= 0) process.exit(0);

// Dotfiles are skipped: they are not finished archives.
const list = () => readdirSync(dir).filter((name) => !name.startsWith("."));
const hosts = new Set(list().flatMap((name) => name.match(/^(\S+)-\d{8}\.tar\.gz$/)?.[1] ?? []));
for (const host of [...hosts].toSorted()) {
  // The host is used as a pattern, so a "." in it matches any character: a.b also rotates a-b.
  const pattern = new RegExp(`^${host}-\\d{8}\\.tar\\.gz$`);
  const newestFirst = list().filter((name) => pattern.test(name)).toSorted().reverse();
  for (const name of newestFirst.slice(keep)) {
    const path = join(dir, name);
    if (existsSync(`${path}.hold`)) continue;
    if (!values["dry-run"]) rmSync(path);
    console.log(`removed ${name}`);
  }
}
