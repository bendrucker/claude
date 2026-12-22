// cell set <ref> -v <text> [-f file]   store a cell's contents (a literal or a =formula)
// cell get <ref> [-f file]             print a cell's contents
import { appendFileSync, readFileSync } from "node:fs";
import { Command } from "../lib/strict";

const SHORT: Record<string, string> = { v: "value", f: "file" };

// The old parser accepted `-v=text` as the value `text` (the README documents `-v=1450`).
// lib/strict follows commander, where `-v=text` means the value `=text`, which would store a
// formula. Rewrite `-x=text` to `--long=text` before parsing. Walk argv the way lib/strict does,
// so the token after a bare option is treated as its value and nothing after `--` is rewritten.
function longEquals(argv: string[]): string[] {
  const out = [...argv];
  for (let i = 0; i < out.length; i++) {
    const token = out[i];
    if (token === "--") break;
    const attached = /^-([a-z])=(.*)$/s.exec(token);
    if (attached && SHORT[attached[1]]) out[i] = `--${SHORT[attached[1]]}=${attached[2]}`;
    else if (/^-[a-z]$/.test(token) || /^--[^=]+$/.test(token)) i++;
  }
  return out;
}

const usage = "usage: cell set <ref> -v <text> [-f file] | cell get <ref> [-f file]";
const [cmd, ...argv] = process.argv.slice(2);
const { opts, args } = new Command(`cell ${cmd ?? ""}`.trim())
  .argument("[ref]")
  .option("-v, --value <text>", "cell contents")
  .option("-f, --file <path>", "sheet file")
  .parse(longEquals(argv));
const file = opts.file ?? "data/sheet.tsv";
const ref = args[0];
if (!ref || !/^[A-Z]+[0-9]+$/.test(ref)) {
  console.error(usage);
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
  console.error(usage);
  process.exit(2);
}
