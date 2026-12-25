import { parse } from "../../../packages/duration/src/index";
export class UsageError extends Error {}
export function parseAge(text: string): number {
  try { return parse(text) / 1000; } catch { throw new UsageError(`invalid age: ${text}`); }
}
