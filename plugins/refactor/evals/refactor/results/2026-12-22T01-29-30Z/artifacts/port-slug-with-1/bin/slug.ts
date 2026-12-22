#!/usr/bin/env bun
// Turn a title into a URL slug.

function slugify(title: string): string {
  return title
    .replace(/[A-Z]/g, (c) => c.toLowerCase()) // ASCII only, like tr: a bare toLowerCase() turns U+212A into "k"
    .replace(/[^a-z0-9]+/g, "-");
}

const title = process.argv.slice(2).join(" ");

// bin/slug passed the title to bash's `echo`, which reads a lone -n, -e or -E (or a mix) as options.
const echoFlags = /^-[neE]+$/.test(title) ? title : "";
const line = (echoFlags ? "" : title) + (echoFlags.includes("n") ? "" : "\n");

// The newline is slugified too, so output ends in "-". bin/tag-release relies on that to separate the date.
process.stdout.write(slugify(line));
