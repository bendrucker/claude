import { parseEnv } from "node:util";

// parseEnv treats these as syntax inside a value, but env files here rely on them
// reaching us as written, so they are swapped for placeholders while it reads a line.
const SYNTAX = ["#", "\\", '"', "'", "`", "\r"];
const hide = (text: string) => text.replace(/[#\\"'`\r]/g, (c) => String.fromCharCode(0xe000 + SYNTAX.indexOf(c)));
const restore = (text: string) => text.replace(/[\uE000-\uE005]/g, (c) => SYNTAX[c.charCodeAt(0) - 0xe000]!);

/** Parse the text of an env file into variables. The first of a repeated key wins. */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  // One line at a time: given the whole file, parseEnv would let the last duplicate win.
  for (const line of text.split(/\r?\n/)) {
    // Trimmed here because parseEnv leaves some whitespace, including a byte order mark.
    const trimmed = line.trim().replace(/\s*=\s*/, "=").replace(/=.*/s, hide).replaceAll("\r", " ");
    for (const [key, raw = ""] of Object.entries(parseEnv(trimmed))) {
      if (key in vars) continue;
      let value = restore(raw);
      const quote = value[0];
      if (value.length > 1 && (quote === '"' || quote === "'") && value.endsWith(quote)) value = value.slice(1, -1);
      vars[key] = quote === "'" ? value : value.replace(/\$\{(\w+)\}/g, (_, name: string) => vars[name] ?? "");
    }
  }
  return vars;
}
