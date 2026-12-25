// cell set <ref> -v <text> [-f file]   store a cell's contents (a literal or a =formula)
// cell get <ref> [-f file]             print a cell's contents
import { appendFileSync, readFileSync } from "node:fs";
import { Command } from "../lib/strict";

const [cmd, ...argv] = process.argv.slice(2);
const { opts, args } = new Command("cell")
  .argument("[ref]")
  .option("-v, --value <text>", "cell contents")
  .option("-f, --file <path>", "sheet to read or write", "data/sheet.tsv")
  .parse(adaptArgv(argv));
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

// Keeps cell's established command line on top of lib/strict, which would otherwise read
// `-v=1450` as the formula "=1450", accept typos like `-value=12` as `-v "alue=12"`, treat `--`
// as a terminator, and reject arguments after the ref (cell ignores them).
function adaptArgv(argv: string[]): string[] {
  const long: Record<string, string> = { v: "value", f: "file" };
  const out: string[] = [];
  let hasRef = false;
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    const short = /^-([vf])=(.*)$/s.exec(token);
    if (short) {
      out.push(`--${long[short[1]]}=${short[2]}`);
    } else if (token === "--" || /^-[vf]./s.test(token)) {
      console.error(`cell: unknown option ${token}`);
      process.exit(2);
    } else if (token.startsWith("-") && token !== "-") {
      out.push(token);
      // The next token is this option's value, whatever it looks like.
      if (!token.includes("=") && i + 1 < argv.length) out.push(argv[++i]);
    } else if (!hasRef) {
      out.push(token);
      hasRef = true;
    }
  }
  return out;
}
