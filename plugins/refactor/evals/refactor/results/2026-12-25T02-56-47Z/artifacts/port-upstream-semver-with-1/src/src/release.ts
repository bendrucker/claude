import { compare } from "semver";
import { parseReleaseTag } from "./version";

export function nextTag(tags: string[]): string {
  const versions = tags.map(parseReleaseTag).filter((v) => v !== null);
  const newest = versions.sort(compare).at(-1)!;
  return `v${newest.inc("patch")}`;
}
