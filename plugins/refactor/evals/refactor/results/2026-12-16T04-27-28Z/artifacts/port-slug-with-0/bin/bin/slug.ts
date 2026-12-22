#!/usr/bin/env bun
// Turn a title into a URL slug.
//
// Port of bin/slug (bash: `echo "$*" | tr '[:upper:]' '[:lower:]' | tr -cs 'a-z0-9' '-'`).
// Quirks kept on purpose because callers depend on them:
//  - The trailing newline from `echo` becomes a trailing "-", and there is no
//    newline at the end of the output. bin/tag-release appends the date
//    directly: "Spring Sale" -> "spring-sale-" + "2026-11-26".
//  - Only ASCII A-Z is lowercased; every other non-[a-z0-9] character
//    (including all non-ASCII) collapses with its neighbours into one "-".
//  - The joined arguments go through bash's `echo`, so an input made only of
//    echo flags (e.g. "-n", "-e", "-nE") is consumed as options.

const text = process.argv.slice(2).join(" ");

let echoed: string;
if (/^-[neE]+$/.test(text)) {
  // bash echo treats this as options and prints no text.
  echoed = text.includes("n") ? "" : "\n";
} else {
  echoed = text + "\n";
}

const slug = echoed
  .replace(/[A-Z]/g, (c) => c.toLowerCase())
  .replace(/[^a-z0-9]+/g, "-");

process.stdout.write(slug);
