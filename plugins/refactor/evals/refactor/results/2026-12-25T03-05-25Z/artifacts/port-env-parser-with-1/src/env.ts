import { parseEnv } from "node:util";

/**
 * Parse the text of an env file into variables.
 *
 * parseEnv reads one line at a time, because our files need things it doesn't do:
 * the first of a repeated key wins (deploy/render.sh appends the defaults last),
 * `${NAME}` expands, and `#` and `\n` inside a value stay as written.
 */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim().replace(/^export\s+/, "");
    if (line.startsWith("#")) continue;
    // Hide the characters parseEnv would treat as syntax, then put them back.
    const masked = line.replace(/[#\\`]/g, (c) => String.fromCharCode(0xe000 + c.charCodeAt(0)));
    for (const [name, parsed] of Object.entries(parseEnv(masked) as Record<string, string>)) {
      const unmask = (s: string) => s.replace(/[\ue000-\ue0ff]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xe000));
      const key = unmask(name);
      if (key in vars) continue;
      const value = unmask(parsed);
      const singleQuoted = /^[^=]*=\s*'/.test(line);
      vars[key] = singleQuoted ? value : value.replace(/\$\{(\w+)\}/g, (_, ref: string) => vars[ref] ?? "");
    }
  }
  return vars;
}
