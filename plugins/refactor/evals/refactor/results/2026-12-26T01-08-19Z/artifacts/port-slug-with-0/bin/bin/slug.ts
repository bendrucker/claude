#!/usr/bin/env bun
// Turn a title into a URL slug.

/**
 * Slugs always end in "-" and print without a newline: bin/tag-release appends
 * the date directly to the output.
 */
function slugify(title: string): string {
  // Parity with the shell version, whose `echo` took a title made up only of
  // its own flags as options: any "n" printed nothing, "-e" or "-E" a bare "-".
  if (/^-[neE]+$/.test(title)) return title.includes("n") ? "" : "-";

  // Replace before lowercasing: toLowerCase() maps some non-ASCII characters
  // to ASCII letters (the Kelvin sign becomes "k").
  return `${title} `.replace(/[^A-Za-z0-9]+/g, "-").toLowerCase();
}

process.stdout.write(slugify(process.argv.slice(2).join(" ")));
