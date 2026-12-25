// cell set <ref> -v <text> [-f file]   store a cell's contents (a literal or a =formula)
// cell get <ref> [-f file]             print a cell's contents
import { appendFileSync, readFileSync } from "node:fs";
import { Command } from "../lib/strict";

const usage = "usage: cell set <ref> -v <text> [-f file] | cell get <ref> [-f file]";

// Callers may write `-v=text` and pass extra arguments, which are ignored. lib/strict.ts would read
// the former as "=text" (a formula) and reject the latter, and would accept `-vtext` and `--`, which
// are errors here. So translate argv before it gets there.
function toStrict(argv: string[]): string[] {
  const flags: string[] = [];
  const positionals: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    const short = /^(-[vf])=(.*)$/s.exec(token);
    if (short) flags.push(short[1], short[2]);
    else if (/^--(value|file)=/.test(token)) flags.push(token);
    // The next argument is this option's value, whatever it looks like.
    else if (/^(-[vf]|--value|--file)$/.test(token)) flags.push(token, ...argv.slice(i + 1, ++i + 1));
    else if (token.startsWith("-") && token !== "-") {
      console.error(`error: unknown option '${token}'`);
      process.exit(2);
    } else positionals.push(token);
  }
  // The ref goes first so that a trailing `-v` cannot take it as its value.
  return [...positionals.slice(0, 1), ...flags];
}

const [cmd, ...argv] = process.argv.slice(2);
const { opts, args } = new Command("cell")
  .argument("[ref]")
  .option("-v, --value <text>", "cell contents")
  .option("-f, --file <file>", "sheet to use")
  .parse(toStrict(argv));
const file = opts.file ?? "data/sheet.tsv";
const ref = args[0];
if (!ref || !/^[A-Z]+[0-9]+$/.test(ref)) {
  console.error(usage);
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
  console.error(usage);
  process.exit(2);
}
