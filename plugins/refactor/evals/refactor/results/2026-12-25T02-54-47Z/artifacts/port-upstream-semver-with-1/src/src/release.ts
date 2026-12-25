import { latestRelease } from "./version";

export function nextTag(tags: string[]): string {
  return `v${latestRelease(tags).inc("patch")}`;
}
