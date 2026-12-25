import semver from "semver";

// Which tags count as releases. Neither strict nor loose semver accepts this same set.
const RELEASE_TAG = /^v?(\d+\.\d+\.\d+)(?:-.+)?$/;

export function nextTag(tags: string[]): string {
  // Suffixes are dropped because they never affect the next patch number.
  const versions = tags.flatMap((t) => RELEASE_TAG.exec(t.trim())?.[1] ?? []);
  // Loose mode allows leading zeros, as in v01.2.3.
  const newest = versions.sort(semver.compareLoose).at(-1);
  const next = newest && semver.inc(newest, "patch", true);
  if (!next) throw new Error(`no usable release tag in ${JSON.stringify(tags)}`);
  return `v${next}`;
}
