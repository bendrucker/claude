// cell set <ref> -v <text> [-f file]   store a cell's contents (a literal or a =formula)
// cell get <ref> [-f file]             print a cell's contents
import { appendFileSync, readFileSync } from "node:fs";
import { Command } from "../lib/strict";

const [cmd, ...argv] = process.argv.slice(2);
const { opts, args } = new Command("cell")
  .argument("[ref]")
  .option("-v, --value <text>", "cell contents")
  .option("-f, --file <path>", "sheet to read or append to")
  .parse(expandShortEquals(argv));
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

// `-v=1450` means the contents `1450`, but Command reads everything after the letter as the value and
// would store `=1450`, a formula. Spell it `--value=1450`, leaving arguments that are option values alone.
function expandShortEquals(argv: string[]): string[] {
  const long: Record<string, string> = { v: "value", f: "file" };
  const out: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    const match = /^-([vf])=(.*)$/s.exec(token);
    out.push(match ? `--${long[match[1]]}=${match[2]}` : token);
    if (/^(-[vf]|--value|--file)$/.test(token) && i + 1 < argv.length) out.push(argv[++i]);
  }
  return out;
}
