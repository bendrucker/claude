// cell set <ref> -v <text> [-f file]   store a cell's contents (a literal or a =formula)
// cell get <ref> [-f file]             print a cell's contents
import { appendFileSync, readFileSync } from "node:fs";
import { Command } from "../lib/strict";

// Callers write `-v=text`, which lib/strict reads as the value "=text", a formula. Rewrite the
// command line so it keeps its meaning: `-v=text` is "text", `-vtext` and `--` are rejected, and
// arguments after the first are ignored.
function adapt(argv: string[]): string[] {
  const out: string[] = [];
  let positionals = 0;
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith("-") || token === "-") {
      if (positionals++ === 0) out.push(token);
      continue;
    }
    if (token === "--" || /^-[a-z][^=]/.test(token)) {
      console.error(`error: unknown option '${token}'`);
      process.exit(2);
    }
    out.push(token.replace(/^-v=/, "--value=").replace(/^-f=/, "--file="));
    // The next argument is this option's value, whatever it looks like: pass it through as is.
    if (["-v", "--value", "-f", "--file"].includes(token) && i + 1 < argv.length) out.push(argv[++i]);
  }
  return out;
}

const [cmd, ...argv] = process.argv.slice(2);
const { opts, args } = new Command("cell")
  .argument("[ref]")
  .option("-v, --value <text>", "cell contents")
  .option("-f, --file <path>", "sheet file")
  .parse(adapt(argv));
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
