export class UsageError extends Error {}

const UNIT: Record<string, number> = { h: 3600, d: 86400, w: 604800 };

/** Parse an age such as `36h`, `14d`, or `2w` into seconds. */
export function parseAge(text: string): number {
  const m = /^(\d+)([hdw]?)$/.exec(text);
  if (!m) throw new UsageError(`invalid age: ${text}`);
  return Number(m[1]) * UNIT[m[2] || "d"];
}
