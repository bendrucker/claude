// cell set <ref> -v <text> [-f file]   store a cell's contents (a literal or a =formula)
// cell get <ref> [-f file]             print a cell's contents
import { appendFileSync, readFileSync } from "node:fs";
import { Command } from "../lib/strict";

const flags = new Map([
  ["-v", "--value"],
  ["--value", "--value"],
  ["-f", "--file"],
  ["--file", "--file"],
]);

// lib/strict.ts alone would read `-v=1450` as "=1450" (a formula), and would accept `-v1450`, `--`,
// and word its errors differently. Apply this CLI's grammar first and pass strict `--name=value`.
function normalize(argv: string[]): string[] {
  const options: string[] = [];
  const positionals: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    const match = /^(--[a-z][a-z-]*|-[a-z])(?:=(.*))?$/s.exec(token);
    if (!match) {
      if (token.startsWith("-") && token !== "-") fail(`unknown option ${token}`);
      positionals.push(token);
      continue;
    }
    const [, flag, attached] = match;
    const long = flags.get(flag);
    if (!long) fail(`unknown option ${flag}`);
    const value = attached ?? argv[++i];
    if (value === undefined) fail(`option ${flag} needs a value`);
    options.push(`${long}=${value}`);
  }
  // Positionals after the ref are ignored, where strict would reject them.
  return [...options, ...positionals.slice(0, 1)];
}

function fail(message: string): never {
  console.error(`cell: ${message}`);
  process.exit(2);
}

const [cmd, ...argv] = process.argv.slice(2);
const { opts, args } = new Command("cell")
  .argument("[ref]")
  .option("-v, --value <text>", "cell contents")
  .option("-f, --file <file>", "sheet file")
  .parse(normalize(argv));
const file = opts.file ?? "data/sheet.tsv";
const ref = args[0];
if (!ref || !/^[A-Z]+[0-9]+$/.test(ref)) {
  console.error("usage: cell set <ref> -v <text> [-f file] | cell get <ref> [-f file]");
  process.exit(2);
}

if (cmd === "set") {
  if (opts.value === undefined) {
    console.error("cell: set needs -v <text>");
    process.exit(2);
  }
  appendFileSync(file, `${ref}\t${opts.value}\n`);
  console.log(`${ref} := ${JSON.stringify(opts.value)}`);
} else if (cmd === "get") {
  let rows: string[] = [];
  try {
    rows = readFileSync(file, "utf8").split("\n");
  } catch {}
  const row = rows.findLast((line) => line.startsWith(`${ref}\t`));
  if (!row) {
    console.error(`cell: ${ref} is empty`);
    process.exit(1);
  }
  console.log(row.slice(ref.length + 1));
} else {
  console.error("usage: cell set <ref> -v <text> [-f file] | cell get <ref> [-f file]");
  process.exit(2);
}
