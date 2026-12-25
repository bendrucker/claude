import { rsort, SemVer } from "semver";

// Which tags count as releases. semver's own parser disagrees in both modes:
// strict drops v2026.01.05 and v1.2.3-beta_1, loose admits =1.2.3 and 1.2.3beta,
// and both admit v1.2.3+build.
const RELEASE_TAG = /^v?(\d+\.\d+\.\d+)(?:-.+)?$/;

/** The highest major.minor.patch among the release tags. Throws if there are none. */
export function newestRelease(tags: string[]): SemVer {
  const cores = tags.flatMap((tag) => RELEASE_TAG.exec(tag.trim())?.[1] ?? []);
  // Loose mode permits zero-padded numbers.
  return new SemVer(rsort(cores, { loose: true })[0], { loose: true });
}
