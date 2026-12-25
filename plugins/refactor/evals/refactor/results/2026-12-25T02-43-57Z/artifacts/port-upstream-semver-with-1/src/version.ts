import semver from "semver";

// Strict parsing rejects zero-padded tags such as v2024.01.05, which would drop them from release tagging.
const options = { loose: true };

export function parse(text: string): semver.SemVer | null {
  return semver.parse(text, options);
}

export function compare(a: string, b: string): number {
  return semver.compare(a, b, options);
}

export function latest(versions: string[]): string {
  return [...versions].sort(compare).at(-1)!;
}
