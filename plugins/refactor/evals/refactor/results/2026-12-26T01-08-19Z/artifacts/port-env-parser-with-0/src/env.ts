import { parseEnv } from "node:util";

/**
 * Parse the text of an env file into variables. The first assignment of a variable wins, and `${NAME}` expands to a
 * variable assigned above it, except in single quotes. `parseEnv` does neither, so it gets one line at a time.
 */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    for (const [key, value] of Object.entries(parseEnv(quoteValue(line)))) {
      if (key in vars) continue;
      vars[key] = /^[^=]*=\s*'/.test(line)
        ? value!
        : value!.replace(/\$\{(\w+)\}/g, (_, name: string) => vars[name] ?? "");
    }
  }
  return vars;
}

/** Quote a line's value so that `parseEnv` keeps `#` and `\n` in it as written. */
function quoteValue(line: string): string {
  return line.replace(/^([^=]*=)\s*(?:(["'])(.*)\2|(\S.*?))\s*$/s, (_line, name: string, _quote, quoted?: string, bare?: string) => {
    const value = quoted ?? bare!;
    // parseEnv expands `\n` in double quotes, and a trailing backslash would escape the closing quote.
    const quote = value.endsWith("\\") ? "" : (["'", "`"].find((q) => !value.includes(q)) ?? "");
    return name + quote + value + quote;
  });
}
