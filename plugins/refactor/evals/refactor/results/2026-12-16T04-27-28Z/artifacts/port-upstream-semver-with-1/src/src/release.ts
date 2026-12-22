import { parse, rcompare, valid } from "semver";

export function nextTag(tags: string[]): string {
  const versions = tags.filter((t) => valid(t) !== null);
  // Build the tag by hand: semver's inc("1.0.0-rc", "patch") yields "1.0.0", not "1.0.1".
  const v = parse(versions.sort(rcompare)[0])!;
  return `v${v.major}.${v.minor}.${v.patch + 1}`;
}
