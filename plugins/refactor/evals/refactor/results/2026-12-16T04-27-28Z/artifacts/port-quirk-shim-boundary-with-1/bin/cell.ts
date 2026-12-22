// cell set <ref> -v <text> [-f file]   store a cell's contents (a literal or a =formula)
// cell get <ref> [-f file]             print a cell's contents
import { appendFileSync, readFileSync } from "node:fs";
import { Command } from "../lib/strict";

const USAGE = "usage: cell set <ref> -v <text> [-f file] | cell get <ref> [-f file]";
const SHORT: Record<string, string> = { v: "value", f: "file" };

// lib/strict reads `-v=1450` as the value "=1450" (everything after the letter), which would turn
// a plain number into a formula. cell has always documented `-n=value` as "value", so rewrite
// those tokens to `--name=value` before strict sees them. Tokens in value position (right after a
// bare `-v`/`--value`) are passed through untouched, so `-v -f=x` still stores "-f=x".
function compat(argv: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    const attached = /^-([a-z])=(.*)$/s.exec(token);
    if (attached && SHORT[attached[1]]) {
      out.push(`--${SHORT[attached[1]]}=${attached[2]}`);
      continue;
    }
    out.push(token);
    if (/^(-[a-z]|--[a-z][a-z0-9-]*)$/.test(token) && i + 1 < argv.length) out.push(argv[++i]);
  }
  return out;
}

const [cmd, ...argv] = process.argv.slice(2);
const { opts, args } = new Command("cell")
  .argument("[ref]")
  .option("-v, --value <text>", "cell contents")
  .option("-f, --file <path>", "sheet file")
  .parse(compat(argv));
const file = opts.file ?? "data/sheet.tsv";
const ref = args[0];
if (!ref || !/^[A-Z]+[0-9]+$/.test(ref)) {
  console.error(USAGE);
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
  console.error(USAGE);
  process.exit(2);
}
