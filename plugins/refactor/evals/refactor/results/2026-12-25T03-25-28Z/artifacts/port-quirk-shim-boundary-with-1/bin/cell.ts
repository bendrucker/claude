// cell set <ref> -v <text> [-f file]   store a cell's contents (a literal or a =formula)
// cell get <ref> [-f file]             print a cell's contents
import { appendFileSync, readFileSync } from "node:fs";
import { Command } from "../lib/strict";

const [cmd, ...argv] = process.argv.slice(2);
const { opts, args } = new Command("cell")
  .argument("[ref]")
  .option("-v, --value <text>", "cell contents")
  .option("-f, --file <path>", "sheet to read or write")
  .parse(expandShort(argv));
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

// Keeps cell's established command line on top of lib/strict, which reads `-v=1450` as the value
// "=1450" (a formula). Rewrites `-v=text` to `--value=text`, rejects attached values (`-v1450`, and
// typos such as `-file`) and `--`, and ignores arguments after the ref.
function expandShort(argv: string[]): string[] {
  const long: Record<string, string> = { v: "--value", f: "--file" };
  const out: string[] = [];
  let hasRef = false;
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith("-") || token === "-") {
      if (!hasRef) out.push(token);
      hasRef = true;
      continue;
    }
    const [, letter, value] = /^-([a-z])(=.*)?$/s.exec(token) ?? [];
    if (!letter && (token === "--" || !token.startsWith("--"))) {
      console.error(`error: unknown option '${token}'`);
      process.exit(2);
    }
    out.push(letter && long[letter] ? long[letter] + (value ?? "") : token);
    // The next argument is this option's value, whatever it looks like.
    if (!token.includes("=") && i + 1 < argv.length) out.push(argv[++i]);
  }
  return out;
}
