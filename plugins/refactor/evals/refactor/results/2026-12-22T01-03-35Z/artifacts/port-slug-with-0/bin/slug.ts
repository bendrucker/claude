#!/bin/sh
":" //; exec bun "$0" -- "$@"
// Turn a title into a URL slug.

// Line 2 runs under sh and is a no-op string to bun; leave it exactly as it is.
// Bun drops a "--" that directly follows the script path, so without the extra
// one added there, a title starting with "--" would lose it.

const title = process.argv.slice(2).join(" ");

// The bash version printed the title with `echo`, which reads a lone -n, -e, -E
// (or a cluster such as -ne) as options: -n prints nothing, the others a newline.
const echoed = /^-[neE]+$/.test(title)
  ? title.includes("n") ? "" : "\n"
  : `${title}\n`;

// The newline becomes a trailing "-", which bin/tag-release relies on to
// separate the slug from the date. No newline is written after it.
// Lowercase after replacing: toLowerCase() on the raw title would turn some
// non-ASCII characters (İ, the Kelvin sign) into ASCII letters.
process.stdout.write(echoed.replace(/[^A-Za-z0-9]+/g, "-").toLowerCase());
