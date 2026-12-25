import { parseEnv } from "node:util";

// Characters parseEnv interprets that env files here need kept as written: comments, escapes, backtick quotes.
const LITERAL = ["#", "\\", "`"];
// Private-use characters stand in for them while parseEnv runs.
const mask = (text: string) => LITERAL.reduce((out, char, i) => out.replaceAll(char, String.fromCharCode(0xe000 + i)), text);
const unmask = (text: string) => text.replace(/[-]/g, (stand) => LITERAL[stand.charCodeAt(0) - 0xe000]!);

/** Parse the text of an env file into variables. */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  // One line at a time: parseEnv keeps the last duplicate, but deploy/render.sh relies on the first one winning.
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith("#")) continue;
    for (const [maskedKey, maskedValue] of Object.entries(parseEnv(mask(line)) as Record<string, string>)) {
      const key = unmask(maskedKey);
      if (key in vars) continue;
      const value = unmask(maskedValue);
      // parseEnv doesn't expand ${NAME}. Single-quoted values stay literal.
      const literal = /^[^=]*=\s*'.*'$/.test(line);
      vars[key] = literal ? value : value.replace(/\$\{(\w+)\}/g, (_, name: string) => vars[name] ?? "");
    }
  }
  return vars;
}
