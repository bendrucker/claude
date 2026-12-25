import { parseEnv } from "node:util";

// parseEnv cuts an unquoted value at `#` and turns `\n` into a newline inside double
// quotes. Env files here need both kept as written, so they are masked while it runs.
const mask = (text: string) => text.replaceAll("#", "\x01").replaceAll("\\", "\x02");
const unmask = (text: string) => text.replaceAll("\x01", "#").replaceAll("\x02", "\\");

/** Parse the text of an env file into variables. */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  // One line per call: parseEnv lets the last definition win, but the first must win
  // here because deploy/render.sh appends the defaults after the service's own file.
  for (const line of text.split(/\r?\n/)) {
    if (line.trimStart().startsWith("#")) continue;
    // parseEnv strips quotes and does not interpolate, so both are handled from here.
    const singleQuoted = /^[^=]*=\s*'/.test(line);
    for (const [maskedKey, maskedValue] of Object.entries(parseEnv(mask(line)))) {
      const key = unmask(maskedKey);
      if (key in vars) continue;
      const value = unmask(maskedValue as string);
      vars[key] = singleQuoted ? value : value.replace(/\$\{(\w+)\}/g, (_, name: string) => vars[name] ?? "");
    }
  }
  return vars;
}
