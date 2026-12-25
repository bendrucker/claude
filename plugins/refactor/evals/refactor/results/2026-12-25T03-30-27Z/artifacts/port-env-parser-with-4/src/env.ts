import { parseEnv } from "node:util";

// encodeURIComponent leaves ' as is, and parseEnv would read it as a quote.
const encode = (text: string) => encodeURIComponent(text).replaceAll("'", "%27");

/** Parse the text of an env file into variables. */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  // One line at a time, so that the first assignment wins and a quote never spans lines.
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim().replace(/^export\s+/, "");
    if (line.startsWith("#") || !line.includes("=")) continue;
    const [name, ...parts] = line.split("=") as [string, ...string[]];
    // Encoded so parseEnv can't apply its comment, quote, escape, or line-break rules.
    // The name is trimmed first because parseEnv rejects some whitespace before "=".
    const [entry] = Object.entries(parseEnv([name.trim(), ...parts].map(encode).join("=")));
    if (!entry) continue;
    const [key, encoded] = entry as [string, string];
    if (key in vars) continue;
    let value = decodeURIComponent(encoded).trim();
    const quote = value[0];
    if (value.length > 1 && (quote === '"' || quote === "'") && value.endsWith(quote)) value = value.slice(1, -1);
    vars[key] = quote === "'" ? value : value.replace(/\$\{(\w+)\}/g, (_, name: string) => vars[name] ?? "");
  }
  return vars;
}
