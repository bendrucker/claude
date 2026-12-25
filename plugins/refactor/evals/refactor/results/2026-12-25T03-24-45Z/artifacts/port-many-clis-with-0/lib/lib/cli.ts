// What the bin/ scripts' callers rely on beyond lib/strict.ts.
import { number, StrictError } from "./strict";

// cron, the README and people's habits use camelCase spellings such as
// --maxAge. Rewrite the listed ones to the kebab-case that strict.ts declares.
export function camelAliases(argv: string[], ...aliases: string[]): string[] {
  return argv.map((token) => {
    const flag = token.split("=", 1)[0];
    if (!aliases.includes(flag)) return token;
    return flag.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`) + token.slice(flag.length);
  });
}

// strict.ts's `number`, plus exponent notation (nightly.sh passes --start 1.5e3).
export const decimal = (value: string) => {
  const [, mantissa, exponent] = /^(.*?)([eE][+-]?\d+)?$/.exec(value)!;
  number(mantissa);
  const result = Number(mantissa + (exponent ?? ""));
  if (!Number.isFinite(result)) throw new StrictError(`'${value}' is not a number`);
  return result;
};
