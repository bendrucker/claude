import { parseEnv } from "node:util";

/** Parse the text of an env file into variables. */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  // One line at a time: parseEnv lets the last duplicate win, but here the first does
  // (deploy/render.sh appends the defaults after the service's own settings).
  for (const line of text.split(/\r?\n/)) {
    const [entry] = Object.entries(parseEnv(hideSyntax(line.trim())));
    if (!entry) continue;
    const key = reveal(entry[0]).trim();
    if (key in vars) continue;
    let value = reveal(entry[1] as string).trim();
    const quote = value[0];
    if (value.length > 1 && (quote === '"' || quote === "'") && value.endsWith(quote)) value = value.slice(1, -1);
    vars[key] = quote === "'" ? value : value.replace(/\$\{(\w+)\}/g, (_, name: string) => vars[name] ?? "");
  }
  return vars;
}

// In a value, parseEnv drops text after `#`, strips quotes and backticks, expands `\n`, and breaks the line at a bare CR.
// Env files here keep those as written (quotes are handled above), so swap them for Unicode
// noncharacters while parseEnv runs. A `#` before the `=` still starts a comment.
const SYNTAX = ["#", '"', "'", "`", "\\", "\r"];

function hideSyntax(line: string): string {
  const eq = line.indexOf("=");
  if (eq === -1) return line;
  const value = line.slice(eq).replace(/[#"'`\\\r]/g, (c) => String.fromCharCode(0xfdd0 + SYNTAX.indexOf(c)));
  return line.slice(0, eq) + value;
}

function reveal(text: string): string {
  return text.replace(/[\ufdd0-\ufdd5]/g, (c) => SYNTAX[c.charCodeAt(0) - 0xfdd0]!);
}
