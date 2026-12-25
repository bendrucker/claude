import { parseEnv } from "node:util";

/** Parse the text of an env file into variables. */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  // One line at a time: the first definition of a key wins, and quotes don't span lines.
  for (const line of text.split(/\r?\n/)) {
    const literal = /^[^=]*=\s*'/.test(line);
    for (const [key, value] of Object.entries(parseEnv(line))) {
      if (Object.hasOwn(vars, key)) continue;
      vars[key] = literal ? value! : value!.replace(/\$\{(\w+)\}/g, (_, name: string) => vars[name] ?? "");
    }
  }
  return vars;
}
