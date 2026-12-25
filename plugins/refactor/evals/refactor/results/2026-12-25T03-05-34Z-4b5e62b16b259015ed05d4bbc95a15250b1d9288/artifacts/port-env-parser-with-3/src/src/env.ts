import { parseEnv } from "node:util";

/**
 * Parse the text of an env file into variables. The first assignment of a name wins, and `${NAME}` expands to an
 * earlier variable except in single quotes. `parseEnv` does neither, so it gets one line at a time.
 */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    for (const [key, value] of Object.entries(parseEnv(quoteLiterally(line)))) {
      if (key in vars) continue;
      const singleQuoted = /^[^=]*=\s*'/.test(line);
      vars[key] = singleQuoted ? value! : value!.replace(/\$\{(\w+)\}/g, (_, name: string) => vars[name] ?? "");
    }
  }
  return vars;
}

/**
 * Requote a line's value where `parseEnv` would change it: it cuts unquoted values at `#`, ends quoted ones at the
 * first matching quote, unescapes `\n` in double quotes, and in Node misreads `export NAME=` with no value.
 */
function quoteLiterally(line: string): string {
  return line.replace(/^([^=]*=)\s*(["']?)(.*?)\2\s*$/s, (_, name: string, _quote, value: string) => {
    if (!/[#"'`]|^\s|\s$|^$/.test(value)) return name + value;
    const quote = ["`", "'", '"'].find((q) => !value.includes(q)) ?? "";
    return name + quote + value + quote;
  });
}
