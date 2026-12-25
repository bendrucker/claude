import semver from "semver";

export interface Version { major: number; minor: number; patch: number; pre?: string }

export function parse(text: string): Version | null {
  const v = semver.parse(text.trim());
  if (!v) return null;
  return { major: v.major, minor: v.minor, patch: v.patch, pre: v.prerelease.join(".") || undefined };
}

export function compare(a: string, b: string): number {
  const bad = [a, b].find((text) => parse(text) === null);
  if (bad !== undefined) throw new Error(`bad version: ${bad}`);
  return semver.compare(a, b);
}

export function latest(versions: string[]): string {
  return [...versions].sort(compare).at(-1)!;
}
