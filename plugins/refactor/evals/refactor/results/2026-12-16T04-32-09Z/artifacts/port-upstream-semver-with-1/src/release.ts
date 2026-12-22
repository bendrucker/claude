import semver from "semver";

export function nextTag(tags: string[]): string {
  const valid = tags.filter((t) => semver.valid(t) !== null);
  const v = semver.parse(semver.maxSatisfying(valid, "*", { includePrerelease: true })!)!;
  return `v${v.major}.${v.minor}.${v.patch + 1}`;
}
