import { parseEnv } from "node:util";

/** Parse the text of an env file into variables. */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  // One line at a time, so that the first assignment of a key wins: deploy/render.sh appends
  // base.env after the service's own file. On the whole text, parseEnv lets the last one win.
  for (const line of text.split(/\r?\n/)) {
    const singleQuoted = /^[^=]*=\s*'.*'/.test(line);
    for (const [key, value] of Object.entries(parseEnv(line) as Record<string, string>)) {
      if (Object.hasOwn(vars, key)) continue;
      // parseEnv does not expand ${NAME}.
      vars[key] = singleQuoted ? value : value.replace(/\$\{(\w+)\}/g, (_, name: string) => vars[name] ?? "");
    }
  }
  return vars;
}
