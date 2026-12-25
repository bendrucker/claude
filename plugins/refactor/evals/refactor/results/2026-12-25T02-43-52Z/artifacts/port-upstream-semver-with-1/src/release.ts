import { parse, rsort } from "semver";

export function nextTag(tags: string[]): string {
  const [v] = rsort(tags.flatMap((t) => parse(t) ?? []));
  return `v${v!.major}.${v!.minor}.${v!.patch + 1}`;
}
