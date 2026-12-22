#!/usr/bin/env bun
// Turn a title into a URL slug.
//
// Output quirks kept from bin/slug (bash) because bin/tag-release depends on them:
//  - the newline `echo` appends is itself turned into "-", so the slug always
//    ends in "-" and is printed with no trailing newline
//  - leading/trailing non-alphanumerics become "-" too; no args gives "-"
//  - a lone argument made only of n/e/E flags (e.g. "-n") is eaten by bash's
//    builtin echo as an option
const text = process.argv.slice(2).join(" ");

let input = text + "\n";
const flags = /^-[neE]+$/.test(text);
if (flags) input = text.includes("n") ? "" : "\n";

const slug = input
  .replace(/[A-Z]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 32)) // ASCII only, like tr
  .replace(/[^a-z0-9]+/g, "-");

process.stdout.write(slug);
