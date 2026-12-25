// cell set <ref> -v <text> [-f file]   store a cell's contents (a literal or a =formula)
// cell get <ref> [-f file]             print a cell's contents
import { appendFileSync, readFileSync } from "node:fs";
import { Command } from "../lib/strict";

const [cmd, ...argv] = process.argv.slice(2);
const command = new Command("cell")
  .argument("[ref]")
  .option("-v, --value <text>", "cell contents")
  .option("-f, --file <file>", "sheet to read or write");
// Arguments after the ref are ignored, so leave room for as many as could be given.
for (const _ of argv) command.argument("[ignored]");
const { opts, args } = command.parse(cellArgv(argv));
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

// Rewrites cell's short-option syntax for the strict parser, which reads everything after the
// letter as the value: `-v=1450` would store the formula "=1450", and `-value=5` would store
// "alue=5". Here `-v=1450` means 1450, and attached values and `--` are unknown options.
function cellArgv(argv: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    const short = /^(-[a-z])=(.*)$/s.exec(token);
    if (short) {
      out.push(short[1], short[2]);
      continue;
    }
    if (token === "--" || /^-[^-]./s.test(token)) {
      console.error(`error: unknown option '${token}'`);
      process.exit(2);
    }
    out.push(token);
    // The next argument is this option's value, whatever it looks like.
    const takesNext = /^-[^=]+$/.test(token);
    if (takesNext && i + 1 < argv.length) out.push(argv[++i]);
  }
  return out;
}
