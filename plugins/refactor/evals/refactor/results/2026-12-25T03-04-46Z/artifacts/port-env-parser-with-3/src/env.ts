import { parseEnv } from "node:util";

/**
 * Parse the text of an env file into variables.
 *
 * Our env files rely on rules `parseEnv` doesn't share, so lines go through it one at a time:
 * - The first assignment of a name wins, because deploy/render.sh appends base.env as defaults.
 * - `${NAME}` expands to an earlier variable, except in single quotes.
 * - `#` inside a value and `\n` inside double quotes are literal.
 */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    for (const [key, quoted] of Object.entries(parseEnv(quoteLiterally(line)))) {
      if (key in vars) continue;
      const value = quoted.replaceAll("\0", "`").replaceAll("\x01", "\\");
      vars[key] = SINGLE_QUOTED.test(line) ? value : value.replace(/\$\{(\w+)\}/g, (_, name: string) => vars[name] ?? "");
    }
  }
  return vars;
}

const SINGLE_QUOTED = /^[^=]*=\s*'/;

/**
 * Requote a line's value in backticks, so `parseEnv` leaves its `#` and `\n` alone. Control characters stand in for
 * the value's own backticks, and for backslashes, since Bun reads one before the closing quote as escaping it.
 */
function quoteLiterally(line: string): string {
  return line.replace(/^([^=]*=)\s*(.*?)\s*$/, (_, name: string, value: string) => {
    const body = value.replace(/^(["'])(.*)\1$/, "$2");
    return `${name}\`${body.replaceAll("`", "\0").replaceAll("\\", "\x01")}\``;
  });
}
