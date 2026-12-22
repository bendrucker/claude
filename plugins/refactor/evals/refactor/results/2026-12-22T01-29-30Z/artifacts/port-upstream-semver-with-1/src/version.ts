import semver from "semver";

// Strict parsing rejects leading zeros, which would drop tags like v2024.01.15.
const options = { loose: true };

export function parse(text: string): semver.SemVer | null {
  return semver.parse(text, options);
}

export function latest(versions: string[]): string {
  return semver.rsort([...versions], options)[0]!;
}
