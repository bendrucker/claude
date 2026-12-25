import { parseEnv } from "node:util";

const HIDDEN = "#\\`\r";

/** Parse the text of an env file into variables. */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  // One line per parseEnv call, so the first definition of a key wins: deploy/render.sh
  // appends base.env after the service's own file.
  for (const line of text.split(/\r?\n/)) {
    if (line.trim().startsWith("#")) continue;
    // parseEnv treats these specially: "#" ends an unquoted value, "\n" in double quotes becomes
    // a newline, backticks are quotes, and a lone "\r" ends a line. Callers get them as written,
    // so each is swapped for a control character while parseEnv runs.
    const masked = line.trim().replace(/[#\\`\r]/g, (c) => String.fromCharCode(HIDDEN.indexOf(c) + 1));
    for (const [key, parsed] of Object.entries(parseEnv(masked))) {
      if (key in vars) continue;
      const value = parsed.replace(/[\x01-\x04]/g, (c) => HIDDEN[c.charCodeAt(0) - 1]!);
      // parseEnv drops the quotes and does not expand ${NAME}. Single-quoted values stay literal.
      const literal = line.slice(line.indexOf("=") + 1).trim().startsWith("'");
      vars[key] = literal ? value : value.replace(/\$\{(\w+)\}/g, (_, name: string) => vars[name] ?? "");
    }
  }
  return vars;
}
