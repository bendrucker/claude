#!/usr/bin/env bun
// Turn a title into a URL slug.
//
// Port of the bash `bin/slug` (echo "$*" | tr '[:upper:]' '[:lower:]' | tr -cs 'a-z0-9' '-').
// Quirks kept for parity, since callers depend on them:
//   - The trailing newline from `echo` becomes a trailing "-" ("Spring Sale" -> "spring-sale-"),
//     which bin/tag-release relies on to separate the slug from the date.
//   - No trailing newline is printed.
//   - Works on bytes: each byte of a non-ASCII character counts as a separator.
//   - If the joined arguments are exactly an echo option word (-n, -e, -E, -neE, ...),
//     echo prints no text: "-n" variants yield "", the rest yield "-".

const input = process.argv.slice(2).join(" ");

let echoed: string;
if (/^-[neE]+$/.test(input)) {
  echoed = input.includes("n") ? "" : "\n";
} else {
  echoed = input + "\n";
}

const out: number[] = [];
for (const byte of Buffer.from(echoed, "utf8")) {
  let b = byte;
  if (b >= 0x41 && b <= 0x5a) b += 0x20; // A-Z -> a-z
  const keep = (b >= 0x61 && b <= 0x7a) || (b >= 0x30 && b <= 0x39);
  if (keep) {
    out.push(b);
  } else if (out[out.length - 1] !== 0x2d) {
    out.push(0x2d); // "-", squeezing runs
  }
}

process.stdout.write(Buffer.from(out));
