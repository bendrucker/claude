#!/bin/sh
":" //; exec bun "$0" -- "$@"
// Turn a title into a URL slug.
// The two lines above run this file with bun. Bun drops the first "--" it sees,
// so we pass one ourselves to keep any "--" that is part of the title.

const title = process.argv.slice(2).join(" ");

// The bash version ran `echo "$*"`, which reads a title such as -n, -e or -neE
// as options: -n printed nothing, the others printed an empty line.
const isEchoOption = /^-[neE]+$/.test(title);
const line = isEchoOption ? (title.includes("n") ? "" : "\n") : `${title}\n`;

// The newline becomes a trailing "-", which tag-release relies on to separate
// the slug from the date. Lowercase last: toLowerCase() turns some non-ASCII
// characters (the Kelvin sign, "İ") into ASCII letters.
process.stdout.write(line.replace(/[^A-Za-z0-9]+/g, "-").toLowerCase());
