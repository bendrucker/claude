#!/usr/bin/env bun
// Turn a title into a URL slug.

function slugify(title: string): string {
  // Lowercase after replacing: toLowerCase() maps some non-ASCII characters to
  // ASCII letters (the Kelvin sign becomes "k"), which would then be kept.
  return title.replace(/[^A-Za-z0-9]+/g, "-").toLowerCase();
}

// What bash's `echo "$title"` printed in the original script. A title that is
// only echo flags, such as "-n" or "-e", was taken as options, not as text.
function echo(title: string): string {
  if (/^-[neE]+$/.test(title)) return title.includes("n") ? "" : "\n";
  return title + "\n";
}

const title = process.argv.slice(2).join(" ");

// echo's newline makes the slug end in "-", and no newline follows it.
// bin/tag-release relies on this: it appends the date directly to get
// "my-title-2025-01-31".
process.stdout.write(slugify(echo(title)));
