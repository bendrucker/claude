import { parseEnv } from "node:util";

/**
 * Parse the text of an env file into variables.
 *
 * parseEnv only reads each line's `KEY=`. Given the value too, it would cut at `#`, expand `\n` in double quotes and
 * leave `${VAR}` alone. Given the whole file, the last key would win, letting base.env override a service.
 */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const eq = line.indexOf("=");
    const [key] = Object.keys(parseEnv(line.slice(0, eq + 1)));
    if (key === undefined || key in vars) continue;
    let value = line.slice(eq + 1).trim();
    const quote = value[0];
    if (value.length > 1 && (quote === '"' || quote === "'") && value.endsWith(quote)) value = value.slice(1, -1);
    vars[key] = quote === "'" ? value : value.replace(/\$\{(\w+)\}/g, (_, name: string) => vars[name] ?? "");
  }
  return vars;
}
