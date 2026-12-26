import { parseEnv } from "node:util";

// Characters parseEnv would interpret inside a value, swapped for Unicode noncharacters while it runs.
const SPECIAL = "#\\`\"'";
const mask = (char: string) => String.fromCharCode(0xfdd0 + SPECIAL.indexOf(char));
const unmask = (text: string) => text.replace(/[\ufdd0-\ufdd4]/g, (char) => SPECIAL[char.charCodeAt(0) - 0xfdd0]);

// Every #, backslash, and backtick, plus any quote that doesn't open or close the whole value.
const LITERAL = /[#\\`]|(?<!^[^=]*=\s*)["'](?=.*\S)/g;

/**
 * Parse the text of an env file into variables.
 *
 * `parseEnv` does the parsing, one line at a time, with these differences that the files in `config/` rely on:
 * - The first assignment of a name wins, because deploy/render.sh puts base.env after the service's own file.
 * - `${NAME}` expands to an earlier variable in the file, except in single quotes.
 * - `#` starts a comment only at the start of a line, and backslashes are literal.
 */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*#/.test(line)) continue;
    const singleQuoted = /^[^=]*=\s*'/.test(line);
    for (const [name, masked] of Object.entries(parseEnv(line.replace(LITERAL, mask)))) {
      if (name in vars) continue;
      const value = unmask(masked!);
      vars[name] = singleQuoted ? value : value.replace(/\$\{(\w+)\}/g, (_, ref: string) => vars[ref] ?? "");
    }
  }
  return vars;
}
