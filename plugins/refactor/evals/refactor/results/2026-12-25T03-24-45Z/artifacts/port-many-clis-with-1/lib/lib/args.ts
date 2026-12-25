// Value parsers and legacy spellings the bin/ scripts need on top of lib/strict.
import { StrictError } from "./strict";

// Number() rather than strict's `number` and `int`: nightly.sh passes 1.5e3, and
// config/league.conf has CRLF line endings, so weekly.sh passes values ending in "\r".
export const finite = (value: string) => {
  const n = Number(value);
  if (!value.trim() || !Number.isFinite(n)) throw new StrictError(`'${value}' is not a number`);
  return n;
};

export const whole = (value: string) => {
  const n = finite(value);
  if (!Number.isSafeInteger(n)) throw new StrictError(`'${value}' is not an integer`);
  return n;
};

export const isoDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) throw new StrictError(`'${value}' is not a YYYY-MM-DD date`);
  return value;
};

// Rewrites the camelCase spellings callers use (--maxAge) to kebab-case (--max-age).
export const acceptCamel = (argv: string[], ...names: string[]) =>
  argv.map((token) => {
    const [flag, ...value] = token.split("=");
    const name = names.find((n) => flag === `--${n}`);
    if (!name) return token;
    return [`--${name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`, ...value].join("=");
  });
