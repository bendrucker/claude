#!/bin/sh
':' //; exec bun "$0" -- "$@"
// Turn a title into a URL slug.
//
// Keep the two lines above exactly as written (no reformatting). Bun drops a
// "--" that comes first, so sh passes a spare one to keep the caller's own.
//
// The slug ends in "-" and has no trailing newline. bin/tag-release relies on
// this: it appends the date directly to the output.

const title = process.argv.slice(2).join(" ");

// Matches the original bash `echo "$*"`, which reads a title such as "-n" or
// "-e" as its own option: "n" prints nothing, otherwise just the newline.
const isEchoOption = /^-[neE]+$/.test(title);
const line = isEchoOption ? (title.includes("n") ? "" : "\n") : `${title}\n`;

const slug = line
  // ASCII only: toLowerCase() on the whole string would turn some non-ASCII
  // characters (such as the Kelvin sign) into ASCII letters.
  .replace(/[A-Z]/g, (letter) => letter.toLowerCase())
  // Each run of other characters, including the newline, becomes one "-".
  .replace(/[^a-z0-9]+/g, "-");

process.stdout.write(slug);
