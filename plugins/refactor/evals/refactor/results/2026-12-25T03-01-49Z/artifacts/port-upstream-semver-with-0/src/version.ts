import semver from "semver";

export interface Version { major: number; minor: number; patch: number; pre?: string }

export function parse(text: string): Version | null {
  const v = semver.parse(text.trim());
  if (!v) return null;
  return { major: v.major, minor: v.minor, patch: v.patch, pre: v.prerelease.join(".") || undefined };
}

export function compare(a: string, b: string): number {
  const x = semver.parse(a.trim());
  const y = semver.parse(b.trim());
  if (!x || !y) throw new Error(`bad version: ${!x ? a : b}`);
  return semver.compare(x, y);
}

export function latest(versions: string[]): string {
  return [...versions].sort(compare).at(-1)!;
}
