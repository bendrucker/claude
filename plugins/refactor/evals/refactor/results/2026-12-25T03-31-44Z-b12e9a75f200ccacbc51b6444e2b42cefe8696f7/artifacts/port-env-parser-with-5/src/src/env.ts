import { parseEnv } from "node:util";

// parseEnv would treat these as comments, escapes, quotes, or separators. Hide them as private-use
// characters so they stay as written. Only a quote right after `=` or at end of line is left visible.
const SPECIAL = /[#\\`:\r]|(?<!^[^=]*=)["'](?!$)/g;
const hide = (s: string) => s.replace(SPECIAL, (c) => String.fromCharCode(0xe000 + c.charCodeAt(0)));
const restore = (s: string) => s.replace(/[\uE000-\uE07F]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xe000));

/** Parse the text of an env file into variables. The first definition of a name wins. */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  // One line per call: parseEnv alone keeps the last duplicate and lets quoted values span lines.
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim().replace(/^export\s+/, "").replace(/\s*=\s*/, "=");
    if (line.startsWith("#")) continue;
    for (const [key, value] of Object.entries(parseEnv(hide(line)) as Record<string, string>)) {
      const name = restore(key);
      if (name in vars) continue;
      const literal = /^[^=]*='/.test(line);
      vars[name] = literal ? restore(value) : restore(value).replace(/\$\{(\w+)\}/g, (_, ref: string) => vars[ref] ?? "");
    }
  }
  return vars;
}
