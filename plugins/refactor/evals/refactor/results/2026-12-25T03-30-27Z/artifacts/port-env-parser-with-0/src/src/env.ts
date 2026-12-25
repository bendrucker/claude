import { parseEnv } from "node:util";

/**
 * Parse the text of an env file into variables.
 *
 * parseEnv reads each name. Values are read here because the config files need
 * `#` and `\n` kept as written and `${VAR}` expanded. It sees one line at a time
 * so that the first definition wins: deploy/render.sh appends the defaults last.
 */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const [key] = Object.keys(parseEnv(line.slice(0, eq).trim() + "="));
    if (key === undefined || key in vars) continue;
    let value = line.slice(eq + 1).trim();
    const quote = value[0];
    if (value.length > 1 && (quote === '"' || quote === "'") && value.endsWith(quote)) value = value.slice(1, -1);
    vars[key] = quote === "'" ? value : value.replace(/\$\{(\w+)\}/g, (_, name: string) => vars[name] ?? "");
  }
  return vars;
}
