import { parse, rsort } from "semver";

// Semver forbids zero-padded numbers, but tags such as v2024.01.05 still count as releases.
// The `loose` option would accept them too, but it misreads v1.2.10.4 as 1.2.1-0.4.
function parseTag(tag: string) {
  return parse(tag.replace(/(?<!\d)0+(?=\d)/g, ""));
}

export function nextTag(tags: string[]): string {
  const versions = tags.map(parseTag).filter((v) => v !== null);
  const newest = rsort(versions)[0]!;
  return `v${newest.major}.${newest.minor}.${newest.patch + 1}`;
}
