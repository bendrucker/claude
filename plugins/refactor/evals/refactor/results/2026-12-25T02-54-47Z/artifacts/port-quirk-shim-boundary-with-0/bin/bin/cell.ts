// cell set <ref> -v <text> [-f file]   store a cell's contents (a literal or a =formula)
// cell get <ref> [-f file]             print a cell's contents
import { appendFileSync, readFileSync } from "node:fs";
import { Command } from "../lib/strict";

const [cmd, ...argv] = process.argv.slice(2);
const { opts, args } = new Command("cell")
  .argument("[ref]") // optional here so that a missing ref gets the usage line below
  .option("-v, --value <text>", "cell contents")
  .option("-f, --file <path>", "sheet to read or write")
  .parse(toStrictArgv(argv));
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

// Rewrites this command's argument syntax into tokens that lib/strict reads the same way.
// `-v=1450` means 1450 here, but strict would take the value as "=1450", which is a formula.
// Strict would also read a mistyped `-value` as `-v alue`, so attached values are rejected,
// and it rejects arguments after the ref, which this command ignores.
function toStrictArgv(argv: string[]): string[] {
  const options: string[] = [];
  const args: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith("-") || token === "-") {
      args.push(token);
      continue;
    }
    const match = /^(--[a-z][a-z-]*|-[a-z])(?:=(.*))?$/s.exec(token);
    if (!match) {
      console.error(`cell: unknown option ${token}`);
      process.exit(2);
    }
    options.push(match[1]);
    const value = match[2] ?? argv[++i];
    if (value !== undefined) options.push(value);
  }
  return [...args.slice(0, 1), ...options]; // ref first, so a trailing option with no value cannot take it
}
