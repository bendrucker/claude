#!/bin/sh
':' //; exec bun "$0" -- "$@"
// ^ Runs this file with bun. Bun drops the first "--" after the script path, so we
//   supply one for it to drop; a `#!/usr/bin/env bun` line would lose the caller's.

// Turn a title into a URL slug.
// Output has no newline and normally ends in "-": bin/tag-release appends the date directly to it.

// The bash version ran `echo "$*"`, so a title that looks like echo's own flags is not printed:
// with "n" (-n, -ne) echo writes nothing, without it (-e, -E) just a newline.
function echo(text: string): string {
  if (!/^-[neE]+$/.test(text)) return `${text}\n`;
  return text.includes("n") ? "" : "\n";
}

const slug = echo(process.argv.slice(2).join(" "))
  // ASCII only: toLowerCase() on the whole string would turn some non-ASCII characters into a-z.
  .replace(/[A-Z]/g, (letter) => letter.toLowerCase())
  .replace(/[^a-z0-9]+/g, "-");

process.stdout.write(slug);
