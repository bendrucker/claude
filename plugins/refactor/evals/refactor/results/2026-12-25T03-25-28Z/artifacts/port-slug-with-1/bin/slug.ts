#!/usr/bin/env bun
// Turn a title into a URL slug.

function slugify(title: string): string {
  return title
    .replace(/[A-Z]/g, (c) => c.toLowerCase()) // ASCII only: U+212A (Kelvin sign) must not become "k"
    .replace(/[^a-z0-9]+/g, "-");
}

// Bun drops a "--" that directly follows the script name. To pass arbitrary
// arguments through intact, run `bun bin/slug.ts -- "$@"`.
const title = process.argv.slice(2).join(" ");

// bin/slug passes the title to bash's `echo`, which takes a lone "-n", "-e", "-E",
// or a combination such as "-ne" as options. "n" drops the newline.
const echoOptions = /^-[neE]+$/.exec(title)?.[0];
const line = echoOptions ? (echoOptions.includes("n") ? "" : "\n") : `${title}\n`;

// The newline is slugified too, so output ends in "-" with no line break.
// bin/tag-release relies on that "-" to separate the slug from the date.
process.stdout.write(slugify(line));
