import semver from "semver";

export interface Version { major: number; minor: number; patch: number; pre?: string }

export function parse(text: string): Version | null {
  const v = semver.parse(text);
  if (!v) return null;
  return {
    major: v.major,
    minor: v.minor,
    patch: v.patch,
    pre: v.prerelease.length ? v.prerelease.join(".") : undefined,
  };
}

export function compare(a: string, b: string): number {
  for (const t of [a, b]) if (!semver.valid(t)) throw new Error(`bad version: ${t}`);
  return semver.compare(a, b);
}

export function latest(versions: string[]): string {
  return [...versions].sort(compare).at(-1)!;
}
