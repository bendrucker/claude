// cell set <ref> -v <text> [-f file]   store a cell's contents (a literal or a =formula)
// cell get <ref> [-f file]             print a cell's contents
import { appendFileSync, readFileSync } from "node:fs";
import { Command } from "../lib/strict";

// The old parser read `-v=1450` as the value "1450", and the README documents that form.
// lib/strict reads everything after a short letter as the value, so the same token would
// store "=1450" -- a formula. Rewrite `-v=x` / `-f=x` in option position to `--value=x` /
// `--file=x` so existing invocations keep their meaning. Tokens consumed as an option's
// value (e.g. the "-f=x" in `-v -f=x`) are passed through untouched.
const LONG: Record<string, string> = { v: "value", f: "file" };
function legacyShortEquals(argv: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === "--") {
      out.push(...argv.slice(i));
      break;
    }
    const eq = /^-([a-z])=(.*)$/s.exec(token);
    if (eq && LONG[eq[1]]) {
      out.push(`--${LONG[eq[1]]}=${eq[2]}`);
      continue;
    }
    out.push(token);
    if (/^(-[vf]|--value|--file)$/.test(token) && i + 1 < argv.length) out.push(argv[++i]);
  }
  return out;
}

const [cmd, ...argv] = process.argv.slice(2);
const { opts, args } = new Command(`cell ${cmd ?? ""}`.trim())
  .argument("[ref]")
  .option("-v, --value <text>", "cell contents")
  .option("-f, --file <path>", "sheet file", "data/sheet.tsv")
  .parse(legacyShortEquals(argv));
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
