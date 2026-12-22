/**
 * `value` as printf's "%.2f" prints it: rounded from the exact binary value,
 * ties to even. `toFixed` rounds ties up and switches to exponents at 1e21.
 */
export function fixed2(value: number): string {
  if (!Number.isFinite(value)) return String(value);
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, value);
  const bits = view.getBigUint64(0);
  const exponent = Number((bits >> 52n) & 0x7ffn);
  const fraction = bits & ((1n << 52n) - 1n);
  const mantissa = exponent ? fraction | (1n << 52n) : fraction;
  const power = (exponent || 1) - 1075;

  let cents = mantissa * 100n;
  if (power >= 0) {
    cents <<= BigInt(power);
  } else {
    const shift = BigInt(-power);
    const half = 1n << (shift - 1n);
    const rest = cents & ((1n << shift) - 1n);
    cents >>= shift;
    if (rest > half || (rest === half && cents & 1n)) cents++;
  }
  const digits = cents.toString().padStart(3, "0");
  return `${bits >> 63n ? "-" : ""}${digits.slice(0, -2)}.${digits.slice(-2)}`;
}
