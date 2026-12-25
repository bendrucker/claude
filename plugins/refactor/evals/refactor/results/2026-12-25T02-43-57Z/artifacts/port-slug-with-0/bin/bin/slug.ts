#!/usr/bin/env bun
// Turn a title into a URL slug.

function slug(title: string): string {
  // Replace before lowercasing: toLowerCase() maps some non-ASCII characters
  // to ASCII letters (the Kelvin sign becomes "k").
  return title.replace(/[^A-Za-z0-9]+/g, "-").toLowerCase();
}

const title = process.argv.slice(2).join(" ");

// bin/slug passes the title through bash's `echo`, which has two visible effects:
// - The newline it appends becomes a trailing "-". bin/tag-release relies on
//   that as the separator before the date.
// - A title that is only echo flags, such as "-n" or "-e", is swallowed, and
//   "n" also drops the newline.
const isEchoFlags = /^-[neE]+$/.test(title);
const echoed = isEchoFlags ? (title.includes("n") ? "" : "\n") : `${title}\n`;

process.stdout.write(slug(echoed));
