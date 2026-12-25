// cell set <ref> -v <text> [-f file]   store a cell's contents (a literal or a =formula)
// cell get <ref> [-f file]             print a cell's contents
import { appendFileSync, readFileSync } from "node:fs";
import { Command } from "../lib/strict";

// Rewrites argv so lib/strict reads it as cell always has. On its own, strict reads -v=1450 as
// "=1450" (a formula), accepts -v1450 and --, and rejects extra arguments, which cell ignores.
function compatible(argv: string[]): string[] {
  const options: string[] = [];
  const positionals: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith("-") || token === "-") {
      positionals.push(token);
    } else if (/^(-[vf]|--value|--file)$/.test(token)) {
      // The next argument is the value, whatever it looks like: pass it through untouched.
      if (i + 1 === argv.length) fail(`option ${token} needs a value`);
      options.push(token, argv[++i]);
    } else if (/^(-[vf]|--value|--file)=/.test(token)) {
      options.push(token.replace(/^-v=/, "--value=").replace(/^-f=/, "--file="));
    } else {
      fail(`unknown option ${/^(--[a-z][a-z-]*|-[a-z])=/.exec(token)?.[1] ?? token}`);
    }
  }
  return [...options, ...positionals.slice(0, 1)];
}

function fail(message: string): never {
  console.error(`cell: ${message}`);
  process.exit(2);
}

const [cmd, ...argv] = process.argv.slice(2);
const { opts, args } = new Command("cell")
  .argument("[ref]")
  .option("-v, --value <text>", "cell contents")
  .option("-f, --file <path>", "sheet file", "data/sheet.tsv")
  .parse(compatible(argv));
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
