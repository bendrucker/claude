// cell set <ref> -v <text> [-f file]   store a cell's contents (a literal or a =formula)
// cell get <ref> [-f file]             print a cell's contents
import { appendFileSync, readFileSync } from "node:fs";
import { Command } from "../lib/strict";

// Callers rely on two things lib/strict.ts does differently: `-v=1450` means "1450" (strict
// reads "=1450", which is a formula), and words after <ref> are ignored. Rewrite argv to match.
// Spellings that were always errors, such as `-v1450` and `--`, stay errors.
function compat(argv: string[]): string[] {
  const words: string[] = [];
  const options: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === "-" || !token.startsWith("-")) words.push(token);
    else if (/^(-[vf]|--value|--file)$/.test(token)) options.push(...argv.slice(i, ++i + 1)); // next is its value
    else if (/^-[vf]=/.test(token)) options.push(token.slice(0, 2), token.slice(3));
    else if (/^--(value|file)=/.test(token)) options.push(token);
    else {
      console.error(`error: unknown option '${token}'`);
      process.exit(2);
    }
  }
  // Options go last so that one missing its value cannot take <ref> as the value.
  return [...words.slice(0, 1), ...options];
}

const [cmd, ...argv] = process.argv.slice(2);
const { opts, args } = new Command("cell")
  .argument("[ref]") // optional here so a missing ref still prints the usage line below
  .option("-v, --value <text>", "cell contents")
  .option("-f, --file <file>", "sheet file")
  .parse(compat(argv));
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
