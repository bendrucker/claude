#!/usr/bin/env bun
// Turn a title into a URL slug.

/**
 * Lowercases ASCII letters and collapses every other run of characters to "-".
 * Non-ASCII letters are separators too, so filter before lowercasing: some of
 * them (e.g. the Kelvin sign) lowercase into ASCII.
 */
function slugify(text: string): string {
  return text.replace(/[^A-Za-z0-9]+/g, "-").toLowerCase();
}

/** What bash's `echo "$*"` prints, including its handling of a lone -n/-e/-E. */
function echo(args: string[]): string {
  const line = args.join(" ");
  if (/^-[neE]+$/.test(line)) return line.includes("n") ? "" : "\n";
  return `${line}\n`;
}

// The newline from echo becomes a trailing "-", which bin/tag-release relies on
// to separate the slug from the date. The output itself has no newline.
process.stdout.write(slugify(echo(process.argv.slice(2))));
