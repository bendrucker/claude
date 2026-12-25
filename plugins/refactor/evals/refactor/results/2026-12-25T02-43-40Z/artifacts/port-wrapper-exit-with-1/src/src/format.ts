/**
 * Format like C's `printf "%.2f"`, which rounds an exact half cent to even.
 * `toFixed` rounds it away from zero.
 */
export function cents(x: number): string {
  // A double lies exactly halfway between two cents only if it is an odd multiple of 1/8.
  if (Math.abs((x * 8) % 2) !== 1) return x.toFixed(2);
  const below = Math.floor(x * 100);
  const even = below % 2 === 0 ? below : below + 1;
  return (even / 100).toFixed(2);
}
