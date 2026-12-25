import { parseEnv } from "node:util";

/**
 * Parse the text of an env file into variables.
 *
 * `parseEnv` reads each line. The files in config/ also rely on rules it doesn't have:
 * - The first assignment of a variable wins, so a service's file overrides the base.env appended to it.
 * - `${NAME}` expands to a variable set earlier in the file, except in single quotes.
 * - `#` starts a comment only at the start of a line, and backslashes and backticks are literal.
 */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith("#")) continue;
    const singleQuoted = /^[^=]*=\s*'/.test(line);
    for (const [key, parsed = ""] of Object.entries(parseEnv(mask(line)))) {
      if (key in vars) continue;
      const value = unmask(parsed);
      vars[key] = singleQuoted ? value : value.replace(/\$\{(\w+)\}/g, (_, name: string) => vars[name] ?? "");
    }
  }
  return vars;
}

// Characters `parseEnv` would interpret but env files here use literally: `#`, `\`, backticks, and any
// quote that isn't the first or last character of the value. Private-use code points stand in for them.
const LITERAL = /[#\\`]|(?<!^[^=]*=\s*)["'](?!$)/g;
const MASK_OFFSET = 0xe000;
const mask = (line: string) => line.replace(LITERAL, (c) => String.fromCharCode(MASK_OFFSET + c.charCodeAt(0)));
const unmask = (value: string) =>
  value.replace(/[\ue022\ue023\ue027\ue05c\ue060]/g, (c) => String.fromCharCode(c.charCodeAt(0) - MASK_OFFSET));
