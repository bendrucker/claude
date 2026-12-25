// cell set <ref> -v <text> [-f file]   store a cell's contents (a literal or a =formula)
// cell get <ref> [-f file]             print a cell's contents
import { appendFileSync, readFileSync } from "node:fs";
import { Command } from "../lib/strict";

const flags: Record<string, string> = { "-v": "--value", "--value": "--value", "-f": "--file", "--file": "--file" };

// Callers write `-v=1450`, which lib/strict would read as the value "=1450". Rewrite argv to `--name=value`
// first, keeping this command's grammar: no attached `-v1450`, no `--`, and extra arguments are ignored.
function canonical(argv: string[]): string[] {
  const options: string[] = [];
  const args: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    const eq = token.indexOf("=");
    const flag = eq === -1 ? token : token.slice(0, eq);
    if (Object.hasOwn(flags, flag)) {
      const value = eq === -1 ? argv[++i] : token.slice(eq + 1);
      if (value === undefined) fail(`option ${flag} needs a value`);
      options.push(`${flags[flag]}=${value}`);
    } else if (token.startsWith("-") && token !== "-") {
      fail(`unknown option ${/^(--[a-z][a-z-]*|-[a-z])(?==)/.exec(token)?.[1] ?? token}`);
    } else {
      args.push(token);
    }
  }
  return [...options, ...args.slice(0, 1)];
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
