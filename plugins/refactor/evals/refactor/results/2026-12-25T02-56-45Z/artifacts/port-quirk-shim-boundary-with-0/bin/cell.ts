// cell set <ref> -v <text> [-f file]   store a cell's contents (a literal or a =formula)
// cell get <ref> [-f file]             print a cell's contents
import { appendFileSync, readFileSync } from "node:fs";
import { Command } from "../lib/strict";

const [cmd, ...argv] = process.argv.slice(2);
const { opts, args } = new Command("cell")
  .argument("[ref]")
  .option("-v, --value <text>", "cell contents")
  .option("-f, --file <path>", "sheet to use", "data/sheet.tsv")
  .parse(toStrict(argv));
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

// Rewrites this command's syntax into the form lib/strict.ts reads the same way. Passed straight
// through, strict would read `-v=1450` as "=1450", accept `-v1450` and `--`, and reject extra arguments.
function toStrict(argv: string[]): string[] {
  const spec: Record<string, string> = { value: "v", file: "f" };
  const short: Record<string, string> = { v: "value", f: "file" };
  const options: string[] = [];
  const args: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    const match = /^(--([a-z][a-z-]*)|-([a-z]))(?:=(.*))?$/s.exec(token);
    if (!match) {
      if (token.startsWith("-") && token !== "-") fail(`unknown option ${token}`);
      args.push(token);
      continue;
    }
    const name = match[2] ?? short[match[3]];
    if (!name || !(name in spec)) fail(`unknown option ${match[1]}`);
    const value = match[4] ?? argv[++i];
    if (value === undefined) fail(`option ${match[1]} needs a value`);
    // `in` also matches inherited names such as --constructor, which are consumed and ignored.
    if (Object.hasOwn(spec, name)) options.push(`--${name}=${value}`);
  }
  // Only the first argument is used; any others are ignored.
  return [...options, "--", ...args.slice(0, 1)];
}

function fail(message: string): never {
  console.error(`cell: ${message}`);
  process.exit(2);
}
