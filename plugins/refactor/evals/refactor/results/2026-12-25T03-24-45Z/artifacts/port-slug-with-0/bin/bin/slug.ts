#!/bin/sh
":" //; exec bun "$0" -- "$@"
// Turn a title into a URL slug.
//
// The two lines above run this file with bun. Keep the "--": bun drops the first
// "--" it sees after the script name, so without it `slug.ts -- foo` would lose
// the user's "--" and print "foo-" instead of "-foo-".

// The slug ends in "-" (from the final newline). bin/tag-release relies on that
// to separate the name from the date it appends.
function slugify(text: string): string {
  return text
    .replace(/[A-Z]/g, (c) => c.toLowerCase()) // ASCII only, unlike toLowerCase() on the whole string
    .replace(/[^a-z0-9]+/g, "-");
}

// Matches bash `echo`: a lone -n, -e, -E (or a mix such as -ne) is an option,
// not text, and -n drops the newline.
function echo(text: string): string {
  if (!/^-[neE]+$/.test(text)) return `${text}\n`;
  return text.includes("n") ? "" : "\n";
}

process.stdout.write(slugify(echo(process.argv.slice(2).join(" "))));
