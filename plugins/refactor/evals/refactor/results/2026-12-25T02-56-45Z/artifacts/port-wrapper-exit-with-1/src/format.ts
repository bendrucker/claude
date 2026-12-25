/**
 * awk's `printf "%.2f"`: rounds the exact binary value, ties to even. `toFixed`
 * rounds ties away from zero and uses exponents from 1e21.
 */
export function fixed2(value: number): string {
  if (!Number.isFinite(value)) return value > 0 ? "+inf" : value < 0 ? "-inf" : "+nan";
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, value);
  const bits = view.getBigUint64(0);
  const exponent = Number((bits >> 52n) & 0x7ffn);
  const fraction = bits & 0xfffffffffffffn;
  const mantissa = exponent ? fraction | (1n << 52n) : fraction;
  const shift = BigInt((exponent || 1) - 1075);

  let cents: bigint;
  if (shift >= 0n) {
    cents = (mantissa << shift) * 100n;
  } else {
    const scaled = mantissa * 100n;
    const unit = 1n << -shift;
    cents = scaled / unit;
    const twice = (scaled % unit) * 2n;
    if (twice > unit || (twice === unit && cents % 2n === 1n)) cents++;
  }

  const digits = cents.toString().padStart(3, "0");
  return `${bits >> 63n ? "-" : ""}${digits.slice(0, -2)}.${digits.slice(-2)}`;
}
