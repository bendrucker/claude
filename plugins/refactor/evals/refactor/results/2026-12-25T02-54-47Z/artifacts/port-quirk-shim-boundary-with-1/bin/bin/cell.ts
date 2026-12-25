// cell set <ref> -v <text> [-f file]   store a cell's contents (a literal or a =formula)
// cell get <ref> [-f file]             print a cell's contents
import { appendFileSync, readFileSync } from "node:fs";
import { Command } from "../lib/strict";

const [cmd, ...argv] = process.argv.slice(2);
const { opts, args } = new Command("cell")
  .argument("[ref]")
  .option("-v, --value <text>", "cell contents")
  .option("-f, --file <path>", "sheet to read or write")
  .parse(toStrict(argv));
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

// Keeps cell's command line as it was before lib/strict, which would read `-v=1450` as the
// formula `=1450`. An option's value is `-v=text`, `--value=text`, or the next argument, taken
// verbatim; `-vtext` and `--` are errors; arguments after the ref are ignored.
function toStrict(argv: string[]): string[] {
  const options: string[] = [];
  const positionals: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith("-") || token === "-") {
      positionals.push(token);
    } else if (/^-[a-z]=/.test(token)) {
      options.push(token.slice(0, 2), token.slice(3));
    } else if (/^--[a-z][a-z-]*=/.test(token)) {
      options.push(token);
    } else if (/^(-[a-z]|--[a-z][a-z-]*)$/.test(token)) {
      options.push(token, ...argv.slice(++i, i + 1));
    } else {
      console.error(`error: unknown option '${token}'`);
      process.exit(2);
    }
  }
  return [...positionals.slice(0, 1), ...options];
}
