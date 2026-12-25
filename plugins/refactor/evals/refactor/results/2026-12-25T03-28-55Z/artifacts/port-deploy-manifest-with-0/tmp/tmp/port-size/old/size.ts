export class UsageError extends Error {}

const UNIT: Record<string, number> = { "": 1, kb: 1024, mb: 1024 ** 2, gb: 1024 ** 3 };

/** Parse a size such as `512KB` or `2MB` into bytes. */
export function parseSize(text: string): number {
  const m = /^(\d+)(kb|mb|gb)?$/i.exec(text.trim());
  if (!m) throw new UsageError(`invalid size: ${text}`);
  return Number(m[1]) * UNIT[(m[2] ?? "").toLowerCase()];
}
