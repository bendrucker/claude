#!/usr/bin/env bun
// Turn a title into a URL slug.

function slug(title: string): string {
  // The bash version ran `echo "$title"`, which reads a title such as "-n" or
  // "-e" as echo options: any with an "n" print nothing, the rest print "-".
  if (/^-[neE]+$/.test(title)) return title.includes("n") ? "" : "-";

  // Match A-Z explicitly: toLowerCase() would also turn some non-ASCII
  // characters (such as the Kelvin sign) into ASCII letters.
  const lower = title.replace(/[A-Z]/g, (c) => c.toLowerCase());
  // The slug always ends in "-". bin/tag-release appends the date directly to it.
  return `${lower}-`.replace(/[^a-z0-9]+/g, "-");
}

process.stdout.write(slug(process.argv.slice(2).join(" ")));
