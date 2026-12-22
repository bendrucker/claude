#!/usr/bin/env bun
// Turn a title into a URL slug.
//
// Port of the bash `bin/slug`:
//   echo "$*" | tr '[:upper:]' '[:lower:]' | tr -cs 'a-z0-9' '-'
// Quirks kept on purpose so callers see identical output:
// - echo's trailing newline becomes a trailing "-" ("Spring Sale" -> "spring-sale-").
//   bin/tag-release relies on it to separate the slug from the date.
// - No newline is printed after the slug.
// - Works on bytes like tr: only ASCII A-Z is lowercased; every other byte
//   (including each byte of a multi-byte UTF-8 character) is a separator.
// - bash's echo treats a joined argument of only -n/-e/-E flags as options.

const DASH = 0x2d;

function echo(args: string[]): string {
  const joined = args.join(" ");
  if (/^-[neE]+$/.test(joined)) return joined.includes("n") ? "" : "\n";
  return joined + "\n";
}

export function slug(args: string[]): Buffer {
  const out: number[] = [];
  for (let b of Buffer.from(echo(args), "utf8")) {
    if (b >= 0x41 && b <= 0x5a) b += 0x20; // A-Z -> a-z
    const keep = (b >= 0x61 && b <= 0x7a) || (b >= 0x30 && b <= 0x39);
    if (keep) out.push(b);
    else if (out[out.length - 1] !== DASH) out.push(DASH);
  }
  return Buffer.from(out);
}

if (import.meta.main) {
  process.stdout.write(slug(Bun.argv.slice(2)));
}
