import { parseEnv } from "node:util";

/**
 * Parse the text of an env file into variables.
 *
 * `parseEnv` reads each line. On top of it, this keeps what the files in config/ rely on: the first
 * definition of a variable wins (deploy/render.sh puts base.env last), `#` and `\n` in a value are
 * literal, and `${NAME}` expands to an earlier variable unless the value is single-quoted.
 */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const expands = !/^[^=]*=\s*'/.test(line);
    for (const [key, value = ""] of Object.entries(parseEnv(quoteLiterally(line)))) {
      if (key in vars) continue;
      vars[key] = expands ? value.replace(/\$\{(\w+)\}/g, (_, name: string) => vars[name] ?? "") : value;
    }
  }
  return vars;
}

/** Requote a line's value so `parseEnv` neither cuts it at `#` nor turns `\n` into a newline. */
function quoteLiterally(line: string): string {
  return line.replace(/^([^#=]+=)\s*(['"]?)(.*?)\2\s*$/, (whole, name: string, _, value: string) => {
    if (value.endsWith("\\")) return name + value; // a closing quote after a backslash reads as escaped
    const quote = ["'", "`", '"'].find((q) => !value.includes(q));
    return quote ? name + quote + value + quote : whole;
  });
}
