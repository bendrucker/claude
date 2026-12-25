import { parseEnv } from "node:util";

// Splits `NAME=value` into the text up to the value, its enclosing quote if any, and the value.
const ASSIGNMENT = /^([^=]*=)\s*(['"]?)(.*?)\2\s*$/s;

/**
 * Parse the text of an env file into variables.
 *
 * Our env files differ from what `parseEnv` accepts, so it gets one line at a time with the value encoded:
 * - The first definition of a name wins, so a service's file overrides the base.env appended to it.
 * - `${NAME}` expands to an earlier variable, except in a value that starts with a single quote.
 * - Values are literal: `#` doesn't start a comment and `\n` isn't a newline.
 */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const [, name, quote, value] = ASSIGNMENT.exec(line) ?? [];
    if (name === undefined) continue;
    for (const [key, encoded] of Object.entries(parseEnv(`${name}"${encodeURIComponent(value)}"`))) {
      if (key in vars) continue;
      const literal = decodeURIComponent(encoded!);
      vars[key] = (quote || literal[0]) === "'" ? literal : literal.replace(/\$\{(\w+)\}/g, (_, ref: string) => vars[ref] ?? "");
    }
  }
  return vars;
}
