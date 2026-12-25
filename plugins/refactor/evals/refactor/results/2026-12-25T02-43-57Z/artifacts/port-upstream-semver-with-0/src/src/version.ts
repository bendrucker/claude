import { compareLoose, parse as parseSemver, type SemVer } from "semver";

// Loose, because strict parsing rejects zero-padded tags such as v2026.01.05,
// and nextTag would silently skip them and bump an older tag.
export function parse(text: string): SemVer | null {
  return parseSemver(text, { loose: true });
}

export const compare = compareLoose;

export function latest(versions: string[]): string {
  return [...versions].sort(compare).at(-1)!;
}
