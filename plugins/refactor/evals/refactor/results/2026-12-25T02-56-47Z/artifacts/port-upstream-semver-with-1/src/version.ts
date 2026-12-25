import { SemVer } from "semver";

// Which tags count as releases. This differs from semver in both modes: zero-padded
// numbers and any "-suffix" are accepted, and "+build" without a suffix is not.
const RELEASE_TAG = /^(v?\d+\.\d+\.\d+)(?:-.+)?$/;

/** The tag's major.minor.patch, or null if it is not a release tag. Any suffix is dropped. */
export function parseReleaseTag(tag: string): SemVer | null {
  const core = RELEASE_TAG.exec(tag.trim())?.[1];
  // Loose mode accepts zero-padded numbers.
  return core === undefined ? null : new SemVer(core, { loose: true });
}
