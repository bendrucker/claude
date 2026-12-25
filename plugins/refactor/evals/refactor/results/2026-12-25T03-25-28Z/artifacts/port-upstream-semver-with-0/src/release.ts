import { newestRelease } from "./version";

export function nextTag(tags: string[]): string {
  return `v${newestRelease(tags).inc("patch")}`;
}
