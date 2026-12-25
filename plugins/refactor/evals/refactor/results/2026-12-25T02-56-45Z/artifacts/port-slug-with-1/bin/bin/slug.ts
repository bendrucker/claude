#!/bin/sh
':' //; exec bun "$0" -- "$@"
// Turn a title into a URL slug.
//
// The two lines above start bun through sh because bun drops the first "--"
// after the script path. The extra "--" is the one it drops, so a "--" typed by
// the caller still reaches the script.

const title = process.argv.slice(2).join(" ");

// A title made up only of echo flags (-n, -e, -E) is read as flags, not text:
// -n prints nothing, and -e or -E alone slugify an empty line.
const isEchoFlag = /^-[neE]+$/.test(title);
const line = isEchoFlag ? (title.includes("n") ? "" : "\n") : `${title}\n`;

// Each run of anything but ASCII letters and digits becomes one "-". That
// includes the final newline, so slugs end in "-" (tag-release relies on it).
// Lowercasing comes last so that no non-ASCII letter can turn into an ASCII one.
process.stdout.write(line.replace(/[^A-Za-z0-9]+/g, "-").toLowerCase());
