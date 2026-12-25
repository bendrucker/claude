#!/usr/bin/env bun
// Turn a title into a URL slug.

/**
 * What bash's `echo "$title"` writes. A title made up only of echo's own flags
 * (`-n`, `-e`, `-E`, `-ne`, ...) is consumed as options instead of printed.
 */
function echo(title: string): string {
  if (/^-[neE]+$/.test(title)) return title.includes("n") ? "" : "\n";
  return `${title}\n`;
}

/**
 * Lowercase ASCII letters and collapse every other run of characters to "-".
 *
 * The line's newline counts as one of those characters, so a slug ends in "-".
 * bin/tag-release relies on that: it appends the date directly to the slug.
 */
function slugify(line: string): string {
  return line
    .replace(/[A-Z]/g, (c) => c.toLowerCase()) // ASCII only: "K" (Kelvin sign) must not become "k"
    .replace(/[^a-z0-9]+/g, "-");
}

process.stdout.write(slugify(echo(process.argv.slice(2).join(" "))));
