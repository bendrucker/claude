import { parseEnv } from "node:util";

/**
 * Parse the text of an env file into variables.
 *
 * `parseEnv` reads each line. The env files also rely on rules it doesn't have:
 * the first assignment of a name wins, `${NAME}` expands to an earlier variable
 * except in single quotes, and `#` and `\n` inside a value are literal.
 */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    if (!line.includes("=")) continue; // Bun's parseEnv also accepts "NAME: value".
    for (const [key, value] of Object.entries(parseEnv(quoteValue(line)))) {
      if (key in vars) continue;
      const literal = /^[^=]*=\s*'/.test(line);
      vars[key] = literal ? value! : value!.replace(/\$\{(\w+)\}/g, (_, name: string) => vars[name] ?? "");
    }
  }
  return vars;
}

/** Quote a line's value where needed so that `parseEnv` returns it unchanged. */
function quoteValue(line: string): string {
  return line.replace(/=\s*(["']?)(.*?)\1\s*$/s, (_, _quote, value: string) => {
    if (!/^[\s"'`]|#|\s$/.test(value)) return `=${value}`;
    // Double quotes turn \n into a newline, and in Bun a trailing backslash escapes the closing quote.
    const quote = ["'", "`", '"'].find((q) => !value.includes(q) && !(q === '"' && value.includes("\\n")));
    if (!quote || value.endsWith("\\")) throw new Error(`env value can't be quoted: ${line.split("=")[0].trim()}`);
    return `=${quote}${value}${quote}`;
  });
}
