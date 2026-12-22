import { parse as parseSemver, type SemVer } from "semver";

// Loose mode keeps zero-padded tags such as v2024.01.15, but it also admits
// near-misses such as "1.2.3beta" and "=1.2.3", which are not release tags here.
const TAG_SHAPE = /^v?\d+\.\d+\.\d+(-.|$)/;

export function parse(text: string): SemVer | null {
  return TAG_SHAPE.test(text.trim()) ? parseSemver(text, { loose: true }) : null;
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
