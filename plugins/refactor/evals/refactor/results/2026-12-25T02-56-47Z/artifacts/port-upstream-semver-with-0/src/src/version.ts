import semver, { type SemVer } from "semver";

// Which tags count as releases. semver alone would also accept "v1.2.3+build" and, in loose mode,
// "=1.2.3" and "1.2.3beta".
const RELEASE_TAG = /^v?(\d+\.\d+\.\d+)(?:-.+)?$/;

export function parse(text: string): SemVer | null {
  const tag = text.trim();
  const core = RELEASE_TAG.exec(tag)?.[1];
  if (!core) return null;
  // Loose mode allows leading zeros ("v2026.01.05"). A label semver can't read ("-foo_bar") is
  // dropped so that the tag still counts as its core version.
  return semver.parse(tag, { loose: true }) ?? semver.parse(core, { loose: true });
}

export function compare(a: string, b: string): number {
  const x = parse(a);
  const y = parse(b);
  if (!x || !y) throw new Error(`bad version: ${!x ? a : b}`);
  return x.compare(y);
}

export function latest(versions: string[]): string {
  return [...versions].sort(compare).at(-1)!;
}
