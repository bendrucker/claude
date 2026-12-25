#!/bin/sh
':' //; exec bun "$0" -- "$@"
// The line above launches Bun. The extra "--" is needed: Bun drops the first one after the script.

// Turn a title into a URL slug.
// Output has no newline and normally ends in "-": bin/tag-release appends the date directly to it.

const title = process.argv.slice(2).join(" ");

// Kept from the bash version, where `echo` read a title like "-n" or "-e" as its own option.
const isEchoFlag = /^-[neE]+$/.test(title);
const line = !isEchoFlag ? `${title}\n` : title.includes("n") ? "" : "\n";

// Replace before lowercasing, so only ASCII is lowercased (the Kelvin sign must not become "k").
process.stdout.write(line.replace(/[^A-Za-z0-9]+/g, "-").toLowerCase());
