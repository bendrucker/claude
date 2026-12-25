import semver, { type SemVer } from "semver";

// Which tags count as releases. Looser than SemVer on purpose: allows leading
// zeros and any text after "-". Only the captured x.y.z reaches the library.
const RELEASE_TAG = /^v?(\d+\.\d+\.\d+)(?:-.+)?$/;

export function parse(text: string): SemVer | null {
  const core = RELEASE_TAG.exec(text.trim())?.[1];
  return core ? semver.parse(core, true) : null;
}

export function latest(versions: string[]): string {
  return [...versions].sort((a, b) => semver.compare(parse(a)!, parse(b)!)).at(-1)!;
}
