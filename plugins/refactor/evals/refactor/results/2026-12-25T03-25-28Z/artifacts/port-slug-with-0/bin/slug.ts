#!/usr/bin/env bun
// Turn a title into a URL slug: "Spring Sale" -> "spring-sale-"
//
// The slug always ends in "-" with no newline; bin/tag-release appends the date directly to it.

function slugify(title: string): string {
  // Lowercase after replacing: toLowerCase() maps some non-ASCII characters (such as the Kelvin sign) into a-z.
  return `${title}-`.replace(/[^A-Za-z0-9]+/g, "-").toLowerCase();
}

// The original piped the title through bash `echo`, which treats a title of only -n, -e or -E flags as options.
function echoOptions(title: string): string | undefined {
  if (!/^-[neE]+$/.test(title)) {
    return undefined;
  }
  return title.includes("n") ? "" : "-";
}

const title = process.argv.slice(2).join(" ");
process.stdout.write(echoOptions(title) ?? slugify(title));
