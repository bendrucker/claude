import semver, { type SemVer } from "semver";

// Which tags count: x.y.z, optionally v-prefixed, ending there or continuing with "-suffix".
// semver's strict mode rejects leading zeros (v2024.01.05), and its loose mode
// alone would also count tags such as "1.2.3beta" and "=1.2.3".
const TAG = /^v?\d+\.\d+\.\d+(-.|$)/;

export function parse(text: string): SemVer | null {
  const tag = text.trim();
  return TAG.test(tag) ? semver.parse(tag, { loose: true }) : null;
}

export function compare(a: string, b: string): number {
  const x = parse(a);
  const y = parse(b);
  if (!x || !y) throw new Error(`bad version: ${!x ? a : b}`);
  return semver.compare(x, y);
}

export function latest(versions: string[]): string {
  return [...versions].sort(compare).at(-1)!;
}
