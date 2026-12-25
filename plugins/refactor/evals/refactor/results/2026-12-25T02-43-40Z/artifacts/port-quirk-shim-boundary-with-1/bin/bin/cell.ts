// cell set <ref> -v <text> [-f file]   store a cell's contents (a literal or a =formula)
// cell get <ref> [-f file]             print a cell's contents
import { appendFileSync, readFileSync } from "node:fs";
import { Command } from "../lib/strict";

// Rewrites cell's command line into the form strict.ts reads the same way. Passed through as is,
// `-v=1450` would store "=1450", `-value` would store "alue", and extra arguments would be an error.
function canonical(argv: string[]): string[] {
  const names: Record<string, string> = { "-v": "--value", "--value": "--value", "-f": "--file", "--file": "--file" };
  const options: string[] = [];
  const positionals: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith("-") || token === "-") {
      positionals.push(token);
      continue;
    }
    const [, flag, attached] = /^(--[a-z][a-z-]*|-[a-z])(?:=(.*))?$/s.exec(token) ?? [token, token];
    if (!Object.hasOwn(names, flag)) fail(`unknown option ${flag}`);
    const value = attached ?? argv[++i];
    if (value === undefined) fail(`option ${flag} needs a value`);
    options.push(`${names[flag]}=${value}`);
  }
  // Only the first argument counts.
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
  .option("-f, --file <path>", "sheet file")
  .parse(canonical(argv));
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
