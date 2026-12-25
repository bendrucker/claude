import { parseEnv } from "node:util";

// parseEnv reads these as comment, escape, quote, or line-break syntax. Env files here mean them literally.
// Each is swapped for a private-use character (U+E000 plus its code) around the call.
const hide = (s: string) => s.replace(/[#\\`"'\r]/g, (c) => String.fromCharCode(0xe000 + c.charCodeAt(0)));
const reveal = (s: string) => s.replace(/[\ue000-\ue07f]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xe000));

/** Parse the text of an env file into variables. The first assignment of a name wins. */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  // One line per call: parseEnv lets the last assignment win and lets quoted values span lines.
  for (const raw of text.split(/\r?\n/)) {
    // parseEnv trims only ASCII whitespace, so trim around the name and value first.
    const line = raw.trim().replace(/^export\s+/, "").replace(/\s*=\s*/, "=");
    // Skips comments, lines without "=", and parseEnv's `name: value` form.
    if (!/^[\w.-]+=/.test(line)) continue;
    // The only quotes that count are a pair around the whole value.
    const [, head, quote, body] = line.match(/^([^=]*=)(["'])(.*)\2$/s) ?? [];
    const masked = quote ? head + quote + hide(body!) + quote : hide(line);
    // A leading single quote, closed or not, turns off ${NAME} expansion.
    const literal = /^[^=]*='/.test(line);
    for (const [key, hidden] of Object.entries(parseEnv(masked))) {
      if (key in vars) continue;
      const value = reveal(hidden!);
      vars[key] = literal ? value : value.replace(/\$\{(\w+)\}/g, (_, ref: string) => vars[ref] ?? "");
    }
  }
  return vars;
}
