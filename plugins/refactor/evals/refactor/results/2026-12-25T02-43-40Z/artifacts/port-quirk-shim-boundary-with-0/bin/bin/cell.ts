// cell set <ref> -v <text> [-f file]   store a cell's contents (a literal or a =formula)
// cell get <ref> [-f file]             print a cell's contents
import { appendFileSync, readFileSync } from "node:fs";
import { Command } from "../lib/strict";

const [cmd, ...argv] = process.argv.slice(2);
const { opts, args } = new Command("cell")
  .argument("[ref]")
  .option("-v, --value <text>", "cell contents")
  .option("-f, --file <path>", "sheet file", "data/sheet.tsv")
  .parse(compatArgv(argv));
const file = opts.file!;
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

// Keeps two spellings cell has always accepted and lib/strict does not: `-v=text` means `text`
// (strict would store `=text`), and arguments after the ref are ignored (strict rejects them).
function compatArgv(argv: string[]): string[] {
  const out: string[] = [];
  let seenRef = false;
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    const equals = /^(-[vf])=(.*)$/s.exec(token);
    if (equals) {
      out.push(equals[1], equals[2]);
    } else if (/^(-[vf]|--value|--file)$/.test(token)) {
      // The next argument is this option's value, whatever it looks like. Copy it untouched.
      out.push(...argv.slice(i, i + 2));
      i++;
    } else if (token.startsWith("-") && token !== "-") {
      out.push(token);
    } else if (!seenRef) {
      out.push(token);
      seenRef = true;
    }
  }
  return out;
}
