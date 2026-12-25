import semver, { type SemVer } from "semver";

// Which tags count as versions. This differs from semver on purpose: any prerelease text is
// accepted ("1.2.3-rc_1"), and a release with build metadata ("1.2.3+5") is not.
const VERSION_TAG = /^v?\d+\.\d+\.\d+(?:-.+)?$/;

export function parse(text: string): SemVer | null {
  const tag = text.trim();
  if (!VERSION_TAG.test(tag)) return null;
  // When semver cannot read the prerelease text, fall back to major.minor.patch alone.
  return semver.parse(tag, { loose: true }) ?? semver.parse(tag.split("-")[0], { loose: true });
}

export function compare(a: string, b: string): number {
  const x = parse(a);
  const y = parse(b);
  if (!x || !y) throw new Error(`bad version: ${!x ? a : b}`);
  return semver.compare(x, y);
}

export function latest(versions: string[]): string {
  return [...versions].sort(compare).at(-1)!;
}
