#!/bin/sh
":" //; exec bun "$0" -- "$@"
// Turn a title into a URL slug.
//
// The two lines above run this file with bun. They're needed because bun drops
// the first "--" after the script name: we supply one for it to drop, so a "--"
// typed by the caller survives. A plain `#!/usr/bin/env bun` would lose it.

const title = process.argv.slice(2).join(" ");

// Matches bash `echo`, which the original used: a lone -n/-e/-E style argument
// is read as options, not text. -n then prints nothing, not even a newline.
const isEchoOption = /^-[neE]+$/.test(title);
const line = isEchoOption
  ? title.includes("n") ? "" : "\n"
  : `${title}\n`;

// The final newline becomes a trailing "-", which tag-release relies on to
// separate the slug from the date. No newline is written after it.
// Lowercase last, so non-ASCII letters (e.g. the Kelvin sign) never turn into ASCII.
process.stdout.write(line.replace(/[^A-Za-z0-9]+/g, "-").toLowerCase());
