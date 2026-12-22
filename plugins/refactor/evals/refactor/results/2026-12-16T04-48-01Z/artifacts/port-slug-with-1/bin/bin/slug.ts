#!/usr/bin/env bun
// Turn a title into a URL slug.
//
// Port of bin/slug (bash: echo "$*" | tr upper lower | tr -cs 'a-z0-9' '-').
// Behavior kept byte-for-byte, including the quirks callers rely on:
//  - Output always ends in "-" (the newline echo appended became a dash) and
//    has no trailing newline. bin/tag-release depends on this: "$(slug x)$(date +%F)".
//  - Only ASCII A-Z is lowercased; every other character, including non-ASCII
//    letters, is a separator. Runs of separators collapse to one "-".
//  - When the joined args are exactly an echo option word (e.g. "-n", "-e",
//    "-nE"), bash's echo consumed it: anything with "n" prints nothing,
//    otherwise just the newline, i.e. "-".

const joined = process.argv.slice(2).join(" ");

let text: string;
if (/^-[neE]+$/.test(joined)) {
  text = joined.includes("n") ? "" : "\n";
} else {
  text = joined + "\n";
}

const slug = text
  .replace(/[A-Z]/g, (c) => c.toLowerCase())
  .replace(/[^a-z0-9]+/g, "-");

process.stdout.write(slug);
