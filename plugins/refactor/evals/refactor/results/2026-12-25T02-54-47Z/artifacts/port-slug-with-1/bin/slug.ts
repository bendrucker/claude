#!/usr/bin/env bun
// Turn a title into a URL slug.

/**
 * Lowercases ASCII letters and collapses every other run of characters to "-".
 *
 * A slug always ends in "-", with no newline after it. bin/tag-release relies on
 * that: it appends the date directly to the slug.
 */
export function slugify(title: string): string {
  // ASCII only: toLowerCase() on the whole title would turn U+212A (Kelvin sign) into "k".
  const lowered = title.replace(/[A-Z]/g, (letter) => letter.toLowerCase());
  return `${lowered}-`.replace(/[^a-z0-9]+/g, "-");
}

/**
 * Applies the bash version's `echo "$*"` quirk: a title that is exactly an echo
 * flag is consumed as one. "-n" prints nothing at all; "-e" and "-E" print "-".
 */
export function slugFromArgs(args: string[]): string {
  const title = args.join(" ");
  if (/^-[neE]+$/.test(title)) return title.includes("n") ? "" : slugify("");
  return slugify(title);
}

if (import.meta.main) {
  // Bun drops a leading "--" argument before this runs, so `slug -- a` gives "a-", not "-a-".
  process.stdout.write(slugFromArgs(process.argv.slice(2)));
}
