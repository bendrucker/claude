import { rsort, SemVer } from "semver";

// Which tags count as releases. This is not the semver grammar: any `-suffix`
// and leading zeros (v2026.01.05) are allowed, `+build` tags are skipped.
const RELEASE_TAG = /^v?(\d+\.\d+\.\d+)(?:-.+)?$/;

/** The highest major.minor.patch among the release tags, without any suffix. Throws if there are none. */
export function latestRelease(tags: string[]): SemVer {
  const releases = tags.flatMap((tag) => RELEASE_TAG.exec(tag.trim())?.[1] ?? []);
  const loose = true; // accept leading zeros
  return new SemVer(rsort(releases, loose)[0], loose);
}
