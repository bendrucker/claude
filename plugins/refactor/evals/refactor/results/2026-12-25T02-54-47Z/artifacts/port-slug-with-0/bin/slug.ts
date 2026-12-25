#!/usr/bin/env bun
// Turn a title into a URL slug.

function slugify(title: string): string {
  // Lowercase ASCII only: toLowerCase() alone also maps characters such as the
  // Kelvin sign (U+212A) to ASCII letters, which would then survive the filter.
  return title
    .replace(/[A-Z]+/g, (upper) => upper.toLowerCase())
    .replace(/[^a-z0-9]+/g, "-");
}

const title = process.argv.slice(2).join(" ");

// The bash version passed the title to `echo`, which takes a title such as "-n"
// or "-e" as options: nothing is left to print, and an "n" drops the newline.
const isEchoOption = /^-[neE]+$/.test(title);
const line = isEchoOption ? (title.includes("n") ? "" : "\n") : `${title}\n`;

// The newline is slugified too, so a slug always ends in "-" and is printed
// without a newline. bin/tag-release relies on that "-" to separate the date.
process.stdout.write(slugify(line));
