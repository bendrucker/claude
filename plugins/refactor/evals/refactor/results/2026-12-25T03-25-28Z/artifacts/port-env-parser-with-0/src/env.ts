import { parseEnv } from "node:util";

/**
 * Parse the text of an env file into variables.
 *
 * Differs from plain `parseEnv` where the files in config/ and deploy/render.sh need it to:
 * the first definition of a variable wins, `${NAME}` expands to an earlier variable (except in
 * single quotes), and `#` and `\n` inside a value are literal.
 */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  // One line at a time, so that an unclosed quote can't swallow the lines after it.
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    for (const [key, encoded] of Object.entries(parseEnv(encodeValue(line)))) {
      if (key in vars) continue;
      const value = decodeURIComponent(encoded);
      const singleQuoted = /^[^=]*=\s*'/.test(line);
      vars[key] = singleQuoted ? value : value.replace(/\$\{(\w+)\}/g, (_, name: string) => vars[name] ?? "");
    }
  }
  return vars;
}

/** URI-encode the value of a `KEY=value` line, so parseEnv finds no comment, quote, or escape in it. */
function encodeValue(line: string): string {
  return line.replace(/^([^=]*=)\s*(.*)$/s, (_, assignment: string, value: string) => {
    const unquoted = value.replace(/^(["'])(.*)\1$/s, "$2");
    return `${assignment}"${encodeURIComponent(unquoted)}"`;
  });
}
