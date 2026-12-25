#!/usr/bin/env bun
// Turn a title into a URL slug.

/**
 * Lowercase ASCII letters and collapse every other run of characters to "-".
 *
 * The slug always ends in "-", which bin/tag-release relies on to separate the
 * slug from the date. Non-ASCII letters are separators, so lowercase only after
 * replacing them: "K" (Kelvin sign) would otherwise become "k".
 */
export function slugify(title: string): string {
  return echo(title).replace(/[^A-Za-z0-9]+/g, "-").toLowerCase();
}

/** The original script used bash `echo`, which reads a title like "-n" as an option. */
function echo(text: string): string {
  if (/^-[neE]+$/.test(text)) {
    return text.includes("n") ? "" : "\n";
  }
  return `${text}\n`;
}

if (import.meta.main) {
  process.stdout.write(slugify(process.argv.slice(2).join(" ")));
}
