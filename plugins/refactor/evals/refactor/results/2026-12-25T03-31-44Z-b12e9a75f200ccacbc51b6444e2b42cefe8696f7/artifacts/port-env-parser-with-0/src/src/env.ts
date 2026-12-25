import { parseEnv } from "node:util";

/** Parse the text of an env file into variables. */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  // One line at a time: on a whole file parseEnv keeps the last duplicate, and
  // deploy/render.sh relies on the first one winning.
  for (const line of text.split(/\r?\n/)) {
    for (const [key, value] of Object.entries(parseEnv(line))) {
      if (key in vars) continue;
      // parseEnv drops the quotes and doesn't expand ${VAR}; single-quoted values stay literal.
      const literal = /=\s*'/.test(line);
      vars[key] = literal ? value : value.replace(/\$\{(\w+)\}/g, (_, name: string) => vars[name] ?? "");
    }
  }
  return vars;
}
