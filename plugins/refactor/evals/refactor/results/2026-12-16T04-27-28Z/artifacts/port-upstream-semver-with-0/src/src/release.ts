import semver from "semver";

export function nextTag(tags: string[]): string {
  const newest = semver.sort(tags.filter((t) => semver.valid(t) !== null)).at(-1);
  if (newest === undefined) throw new Error("no valid version tags");
  const v = semver.parse(newest)!;
  // Bump the patch of the release line explicitly: semver.inc("1.0.0-rc.1", "patch")
  // would yield 1.0.0, but callers expect the next patch after any existing tag.
  return `v${v.major}.${v.minor}.${v.patch + 1}`;
}
