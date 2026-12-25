#!/bin/sh
':' //; exec bun "$0" -- "$@"
// Turn a title into a URL slug.
//
// The two lines above run this file with bun. A plain `env bun` shebang would
// lose a leading `--` argument: bun drops one, so we give it a spare.

function slug(title: string): string {
  // Each run of anything but ASCII letters and digits becomes one "-".
  // Lowercase afterwards: some non-ASCII characters lowercase into ASCII.
  // The added newline makes every slug end in "-", which bin/tag-release
  // relies on to separate the date.
  return `${title}\n`.replace(/[^A-Za-z0-9]+/g, "-").toLowerCase();
}

const title = process.argv.slice(2).join(" ");

// bin/slug passes the title to `echo`, which reads these as options, not text.
// With -n it prints nothing; with only -e or -E it prints an empty line.
if (/^-[neE]+$/.test(title)) {
  process.stdout.write(title.includes("n") ? "" : "-");
} else {
  process.stdout.write(slug(title));
}
