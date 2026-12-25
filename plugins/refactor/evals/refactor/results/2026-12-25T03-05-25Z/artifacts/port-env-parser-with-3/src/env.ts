import { parseEnv } from "node:util";

// Stand-ins for characters parseEnv would interpret: it cuts unquoted values at `#`
// and turns `\n` inside double quotes into a newline. Values here keep both as written.
const HASH = "\u0001";
const BACKSLASH = "\u0002";

/**
 * Parse the text of an env file into variables.
 *
 * parseEnv reads one line at a time because deployed files are a service's env file
 * followed by the defaults (deploy/render.sh), so the first definition of a key must win.
 * parseEnv on the whole text would keep the last. It also does not expand `${NAME}`.
 */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    if (line.trimStart().startsWith("#")) continue;
    const singleQuoted = /=\s*'.*'\s*$/.test(line);
    const masked = line.replaceAll("#", HASH).replaceAll("\\", BACKSLASH);
    for (const [key, raw] of Object.entries(parseEnv(masked) as Record<string, string>)) {
      if (Object.hasOwn(vars, key)) continue;
      const value = raw.replaceAll(HASH, "#").replaceAll(BACKSLASH, "\\");
      vars[key] = singleQuoted ? value : value.replace(/\$\{(\w+)\}/g, (_, name: string) => vars[name] ?? "");
    }
  }
  return vars;
}
