import { parseEnv } from "node:util";

// parseEnv treats these as syntax, but in our env files they are literal text.
// Each is swapped for a private-use character while parseEnv runs.
const LITERAL = "#\\`\"'";
const hide = (s: string) => s.replace(/[#\\`"']/g, (c) => String.fromCharCode(0xe000 + LITERAL.indexOf(c)));
const restore = (s: string) => s.replace(/[-]/g, (c) => LITERAL[c.charCodeAt(0) - 0xe000]!);

/** Parse the text of an env file into variables. */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  // One line at a time: the first assignment wins, and a quoted value never spans lines.
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    // A line without "=" is skipped. parseEnv would also read "KEY: value".
    const assignment = line.match(/^([^=]*=\s*)(["']?)(.*)\2$/);
    if (line.startsWith("#") || !assignment) continue;
    // Only a quote pair around the whole value counts as quoting.
    const [, head, quote, body] = assignment as unknown as [string, string, string, string];
    for (const [key, hidden] of Object.entries(parseEnv(head.trimEnd() + quote + hide(body) + quote) as Record<string, string>)) {
      if (key in vars) continue;
      const value = restore(hidden);
      // A leading single quote turns off ${VAR}, even with no closing quote.
      vars[key] = (quote || body).startsWith("'") ? value : value.replace(/\$\{(\w+)\}/g, (_, name: string) => vars[name] ?? "");
    }
  }
  return vars;
}
