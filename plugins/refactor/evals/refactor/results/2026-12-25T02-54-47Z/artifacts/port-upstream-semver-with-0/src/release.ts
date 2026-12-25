import { rsort } from "semver";
import { parseReleaseTag } from "./version";

export function nextTag(tags: string[]): string {
  const versions = tags.map(parseReleaseTag).filter((v) => v !== null);
  const v = rsort(versions)[0]!;
  return `v${v.major}.${v.minor}.${v.patch + 1}`;
}
