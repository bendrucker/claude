import { parseEnv } from "node:util";

/**
 * Parse the text of an env file into variables.
 *
 * `parseEnv` reads each line. The files here also rely on rules it doesn't have: the first definition of a variable
 * wins, `${NAME}` expands to an earlier variable except in single quotes, and `#` and `\n` in a value are literal.
 */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const raw of text.split(/\r?\n/)) {
    let singleQuoted = false;
    // Requote the value, because parseEnv cuts an unquoted one at "#" and turns \n into a newline in double quotes.
    const line = raw.trim().replace(/^([^=]*=)\s*(["']?)(.*)\2$/s, (_, name: string, quote: string, value: string) => {
      singleQuoted = (quote || value[0]) === "'";
      const delimiter = ["`", "'", '"'].find((q) => !value.includes(q)) ?? "`";
      return name + delimiter + value + delimiter;
    });
    for (const [key, value = ""] of Object.entries(parseEnv(line))) {
      if (key in vars) continue;
      vars[key] = singleQuoted ? value : value.replace(/\$\{(\w+)\}/g, (_, name: string) => vars[name] ?? "");
    }
  }
  return vars;
}
