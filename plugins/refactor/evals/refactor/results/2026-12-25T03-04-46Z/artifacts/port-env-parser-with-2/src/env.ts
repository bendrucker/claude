import { parseEnv } from "node:util";

/**
 * Parse the text of an env file into variables.
 *
 * `parseEnv` reads each assignment. The files in `config/` also rely on rules it doesn't have:
 * - The first assignment of a name wins, because `deploy/render.sh` puts defaults last.
 * - `${NAME}` expands to an earlier variable, except in single quotes.
 * - `#` and `\n` inside a value are literal, and a value ends with its line.
 */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const singleQuoted = /^[^=]*=\s*'/.test(line);
    for (const [name, encoded] of Object.entries(parseEnv(encodeValue(line)))) {
      if (name in vars) continue;
      const value = decodeURIComponent(encoded);
      vars[name] = singleQuoted ? value : value.replace(/\$\{(\w+)\}/g, (_, ref: string) => vars[ref] ?? "");
    }
  }
  return vars;
}

/** Percent-encode the characters `parseEnv` would interpret in a line's value, leaving its outer quotes. */
function encodeValue(line: string): string {
  return line.trim().replace(/=\s*(.*)$/, (_, value: string) => {
    const encoded = value.replace(/[%#\\`]|(?<=.)["'](?=.)/g, (c) => `%${c.charCodeAt(0).toString(16)}`);
    return `=${encoded}`;
  });
}
