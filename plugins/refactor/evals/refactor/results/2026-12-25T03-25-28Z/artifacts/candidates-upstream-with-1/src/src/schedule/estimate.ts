// Estimates are written in team units: "bd" is a business day (Mon-Fri),
// "sp" is a sprint of 10 business days, and "h" is a focus hour (6 per business day).
const UNITS: Record<string, number> = { h: 1 / 6, bd: 1, sp: 10 };

export function parseEstimate(text: string): number {
  let total = 0;
  for (const m of text.matchAll(/(\d+(?:\.\d+)?)\s*(sp|bd|h)\b/g)) {
    total += Number(m[1]) * UNITS[m[2]];
  }
  if (total === 0 && text.trim() !== "0") throw new Error(`bad estimate: ${text}`);
  return total;
}

export function dueDate(start: Date, estimate: string): Date {
  let days = Math.ceil(parseEstimate(estimate));
  const d = new Date(start);
  while (days > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    const dow = d.getUTCDay();
    if (dow !== 0 && dow !== 6) days--;
  }
  return d;
}
