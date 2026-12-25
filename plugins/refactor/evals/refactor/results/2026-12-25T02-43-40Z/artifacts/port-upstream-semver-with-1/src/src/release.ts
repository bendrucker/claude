import { parse, rsort } from "semver";

export function nextTag(tags: string[]): string {
  const [v] = rsort(tags.map((t) => parse(t)).filter((v) => v !== null));
  // Not semver.inc: it turns 1.3.0-rc.1 into 1.3.0, and the next tag here is 1.3.1.
  return `v${v.major}.${v.minor}.${v.patch + 1}`;
}
