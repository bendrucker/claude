// cell set <ref> -v <text> [-f file]   store a cell's contents (a literal or a =formula)
// cell get <ref> [-f file]             print a cell's contents
import { appendFileSync, readFileSync } from "node:fs";
import { Command } from "../lib/strict";

const [cmd, ...argv] = process.argv.slice(2);
// The old parser accepted `-v=text` / `-f=path` (the README uses it); strict reads that as the
// value "=text". Rewrite the short `-x=value` form to `-x value` so those callers keep working.
// A token that is the value of a preceding option is passed through untouched.
const normalized: string[] = [];
for (let i = 0; i < argv.length; i++) {
  const token = argv[i];
  const short = /^-([vf])=(.*)$/s.exec(token);
  if (short) normalized.push(`-${short[1]}`, short[2]);
  else if (/^(-[vf]|--value|--file)$/.test(token) && i + 1 < argv.length) normalized.push(token, argv[++i]);
  else normalized.push(token);
}
const { opts, args } = new Command("cell")
  .argument("<ref>")
  .option("-v, --value <text>", "cell contents")
  .option("-f, --file <path>", "sheet file")
  .parse(normalized);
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
