const UNITS: Record<string, number> = { ms: 1, s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };

export class DurationError extends Error {
  override name = "DurationError";
}

export function parseDuration(text: string): number {
  const input = String(text ?? "").trim();
  if (input === "") throw new DurationError("empty duration");
  // Sticky: every token must start where the previous one ended, so any
  // stray character (leading, trailing, or between tokens) is rejected.
  const token = /(\d+(?:\.\d+)?)(ms|s|m|h|d)/y;
  let total = 0;
  let pos = 0;
  while (pos < input.length) {
    token.lastIndex = pos;
    const match = token.exec(input);
    if (!match) throw new DurationError(`bad duration: ${text}`);
    total += Number(match[1]) * UNITS[match[2]];
    pos = token.lastIndex;
  }
  // Round once on the total, not per token.
  return Math.round(total);
}

export function formatDuration(ms: number): string {
  if (ms < 0) throw new DurationError("negative duration");
  if (ms === 0) return "0s";
  const parts: string[] = [];
  let rest = ms;
  for (const [unit, size] of [["d", 86_400_000], ["h", 3_600_000], ["m", 60_000], ["s", 1000], ["ms", 1]] as const) {
    const n = Math.floor(rest / size);
    if (n) parts.push(`${n}${unit}`);
    rest -= n * size;
  }
  return parts.join(" ");
}
