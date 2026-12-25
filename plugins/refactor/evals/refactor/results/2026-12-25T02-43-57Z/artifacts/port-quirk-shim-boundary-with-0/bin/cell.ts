// cell set <ref> -v <text> [-f file]   store a cell's contents (a literal or a =formula)
// cell get <ref> [-f file]             print a cell's contents
import { appendFileSync, readFileSync } from "node:fs";
import { Command } from "../lib/strict";

const [cmd, ...argv] = process.argv.slice(2);
const { opts, args } = new Command("cell")
  .argument("[ref]")
  .option("-v, --value <text>", "cell contents")
  .option("-f, --file <path>", "sheet file")
  .parse(legacyArgv(argv));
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

// Keeps two forms this command has always accepted but the strict parser reads differently:
// `-v=text` means `-v text` (strict would store "=text", a formula), and arguments after the
// ref are ignored. An option's separate value is copied as is, even if it looks like an option.
function legacyArgv(argv: string[]): string[] {
  const out: string[] = [];
  let hasRef = false;
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    const short = /^(-[a-z])=(.*)$/s.exec(token);
    if (short) {
      out.push(short[1], short[2]);
    } else if (/^(-[a-z]|--[a-z][a-z-]*)$/.test(token)) {
      out.push(...argv.slice(i, i + 2));
      i++;
    } else if (token.startsWith("-") && token !== "-") {
      out.push(token);
    } else if (!hasRef) {
      out.push(token);
      hasRef = true;
    }
  }
  return out;
}
