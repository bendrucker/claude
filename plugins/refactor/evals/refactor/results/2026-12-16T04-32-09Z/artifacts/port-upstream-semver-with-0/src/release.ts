import semver from "semver";

export function nextTag(tags: string[]): string {
  const newest = semver.rsort(tags.filter((t) => semver.valid(t) !== null))[0];
  if (newest === undefined) throw new Error("no valid version tags");
  const v = semver.parse(newest)!;
  return `v${v.major}.${v.minor}.${v.patch + 1}`;
}
