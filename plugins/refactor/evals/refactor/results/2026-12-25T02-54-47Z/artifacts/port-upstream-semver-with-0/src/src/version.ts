import { parse, type SemVer } from "semver";

/**
 * The major.minor.patch a release tag names, or null if it isn't a release tag.
 *
 * semver's strict mode rejects tags we count (`v2026.01.05`, `v1.2.3-rc_1`), so
 * drop the prerelease and parse loosely, then exclude what loose mode adds:
 * `=1.2.3`, `1.2.3beta`, and build metadata (`1.2.3+5`).
 */
export function parseReleaseTag(tag: string): SemVer | null {
  const core = tag.trim().replace(/-.+$/, "");
  if (!/^v?\d\S*$/.test(core)) return null;
  const version = parse(core, { loose: true });
  if (!version || version.prerelease.length || version.build.length) return null;
  return version;
}
