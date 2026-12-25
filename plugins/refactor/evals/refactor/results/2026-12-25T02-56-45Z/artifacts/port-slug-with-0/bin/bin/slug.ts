#!/bin/sh
":" //; exec bun "$0" -- "$@"
// The two lines above run this file with bun. Bun drops the first "--" after
// the script path, so we add one for it to drop and keep the caller's own.

// Turn a title into a URL slug.
//
// The output has no trailing newline and normally ends in "-":
// bin/tag-release appends the date directly to it.

function slug(title: string): string {
  // The bash version passed the title to `echo`, which reads an argument such
  // as -n, -e or -neE as options instead of text.
  if (/^-[neE]+$/.test(title)) return title.includes("n") ? "" : "-";

  // The newline is the one `echo` added; it becomes the trailing "-".
  return `${title}\n`
    // ASCII only: toLowerCase() on the whole string would also turn some
    // non-ASCII characters, such as the Kelvin sign, into ASCII letters.
    .replace(/[A-Z]/g, (letter) => letter.toLowerCase())
    .replace(/[^a-z0-9]+/g, "-");
}

process.stdout.write(slug(process.argv.slice(2).join(" ")));
