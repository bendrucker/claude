// cell set <ref> -v <text> [-f file]   store a cell's contents (a literal or a =formula)
// cell get <ref> [-f file]             print a cell's contents
import { appendFileSync, readFileSync } from "node:fs";
import { Command } from "../lib/strict";

// Callers rely on forms that lib/strict reads differently: `-v=x` means "x" (strict: "=x"), and
// arguments after <ref> are ignored (strict: error). Attached values (`-vx`) and `--` stay rejected.
// Returns the ref first, then every option as `--name=value`.
function toStrictArgv(argv: string[]): string[] {
  const flags = new Map([["-v", "--value"], ["--value", "--value"], ["-f", "--file"], ["--file", "--file"]]);
  const options: string[] = [];
  let ref: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith("-") || token === "-") {
      ref ??= token;
      continue;
    }
    const [, flag = token, attached] = /^(--[a-z][a-z-]*|-[a-z])=(.*)$/s.exec(token) ?? [];
    const long = flags.get(flag);
    if (!long) fail(`unknown option ${flag}`);
    const value = attached ?? argv[++i];
    if (value === undefined) fail(`option ${flag} needs a value`);
    options.push(`${long}=${value}`);
  }
  return ref === undefined ? options : [ref, ...options];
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
  .parse(toStrictArgv(argv));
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
