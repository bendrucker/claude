import { latest, parse } from "./version";

export function nextTag(tags: string[]): string {
  const valid = tags.filter((t) => parse(t) !== null);
  const v = parse(latest(valid))!;
  return `v${v.major}.${v.minor}.${v.patch + 1}`;
}
