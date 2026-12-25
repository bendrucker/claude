#!/usr/bin/env -S bash -c 'exec bun "$0" -- "$@"'
// Turn a title into a URL slug.
// The output keeps a trailing "-" and has no newline: bin/tag-release appends the date to it.
// The shebang adds a "--" for bun to consume. Without it, bun drops the first "--" in the title.

const title = process.argv.slice(2).join(" ");

// Matches the original `echo "$*" | tr ...`: echo ends the title with a newline
// (hence the trailing "-"), but reads a lone -n, -e, -E, -ne, ... as its own
// options and drops the title, and -n also drops the newline.
const isEchoOption = /^-[neE]+$/.test(title);
const line = !isEchoOption ? `${title}\n` : title.includes("n") ? "" : "\n";

// Only ASCII letters and digits survive. Lowercase after replacing, because
// toLowerCase() turns some non-ASCII characters (such as the Kelvin sign) into ASCII.
process.stdout.write(line.replace(/[^A-Za-z0-9]+/g, "-").toLowerCase());
