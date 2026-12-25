import { parseEnv } from "node:util";

// parseEnv would treat these as syntax (inline comments, "\n" escapes, backtick
// quotes), but env files here mean them literally. Each is swapped for a
// private-use character while parseEnv runs.
const LITERALS = [["#", "\uE000"], ["\\", "\uE001"], ["`", "\uE002"]] as const;
const mask = (text: string) => LITERALS.reduce((out, [char, stand]) => out.replaceAll(char, stand), text);
const unmask = (text: string) => LITERALS.reduce((out, [char, stand]) => out.replaceAll(stand, char), text);

/** Parse the text of an env file into variables. */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  // One line at a time: the first definition of a key wins (deploy/render.sh
  // appends the defaults last), and quoted values don't span lines.
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith("#")) continue;
    const singleQuoted = /^[^=]*=\s*'/.test(line);
    for (const [key, parsed] of Object.entries(parseEnv(mask(line)) as Record<string, string>)) {
      const name = unmask(key);
      if (name in vars) continue;
      const value = unmask(parsed);
      // ${NAME} refers to an earlier variable, except in single quotes.
      vars[name] = singleQuoted ? value : value.replace(/\$\{(\w+)\}/g, (_, ref: string) => vars[ref] ?? "");
    }
  }
  return vars;
}
