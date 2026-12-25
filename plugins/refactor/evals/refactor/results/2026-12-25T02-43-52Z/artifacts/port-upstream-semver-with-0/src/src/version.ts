import { compare as semverCompare, parse as semverParse } from "semver";

export interface Version { major: number; minor: number; patch: number; pre?: string }

export function parse(text: string): Version | null {
  const v = semverParse(text);
  if (!v) return null;
  const { major, minor, patch, prerelease } = v;
  return { major, minor, patch, pre: prerelease.length ? prerelease.join(".") : undefined };
}

export function compare(a: string, b: string): number {
  return semverCompare(a, b);
}

export function latest(versions: string[]): string {
  return [...versions].sort(compare).at(-1)!;
}
