import semver, { type SemVer } from "semver";

// Limits which tags count as versions: loose mode alone would also take "1.2.3rc1" or "=1.2.3",
// and build metadata ("1.2.3+build") is not a release tag here.
const TAG = /^v?\d+\.\d+\.\d+($|-.)/;

// Loose mode keeps zero-padded tags such as "v2024.01.05".
export function parse(text: string): SemVer | null {
  return TAG.test(text.trim()) ? semver.parse(text, { loose: true }) : null;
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
