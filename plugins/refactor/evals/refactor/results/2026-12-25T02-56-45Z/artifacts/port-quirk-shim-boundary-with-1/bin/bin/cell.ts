// cell set <ref> -v <text> [-f file]   store a cell's contents (a literal or a =formula)
// cell get <ref> [-f file]             print a cell's contents
import { appendFileSync, readFileSync } from "node:fs";
import { Command } from "../lib/strict";

const LONG = { value: "v", file: "f" };
const SHORT: Record<string, string> = { v: "value", f: "file" };

// lib/strict reads some command lines differently from the grammar cell has always accepted
// (`-v=1450` would store "=1450", a formula). Rewrite argv to `--name=value` options, then `--`,
// then the ref, so that strict has only one way to read it.
function canonical(argv: string[]): string[] {
  const options: string[] = [];
  const positionals: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    const match = /^(--([a-z][a-z-]*)|-([a-z]))(?:=(.*))?$/s.exec(token);
    if (!match) {
      // Rejects `--` and attached values such as `-v1450`.
      if (token.startsWith("-") && token !== "-") fail(`unknown option ${token}`);
      positionals.push(token);
      continue;
    }
    const name = match[2] ?? SHORT[match[3]];
    // `in` also lets `--constructor` through, as before: it takes a value and is ignored.
    if (!name || !(name in LONG)) fail(`unknown option ${match[1]}`);
    const value = match[4] ?? argv[++i];
    if (value === undefined) fail(`option ${match[1]} needs a value`);
    if (Object.hasOwn(LONG, name)) options.push(`--${name}=${value}`);
  }
  // Positionals after the first are ignored.
  return [...options, "--", ...positionals.slice(0, 1)];
}

function fail(message: string): never {
  console.error(`cell: ${message}`);
  process.exit(2);
}

const [cmd, ...argv] = process.argv.slice(2);
const { opts, args } = new Command("cell")
  .argument("[ref]")
  .option("-v, --value <text>", "cell contents")
  .option("-f, --file <file>", "sheet file", "data/sheet.tsv")
  .parse(canonical(argv));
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
