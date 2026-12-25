import { parseEnv } from "node:util";

/** Parse the text of an env file into variables. */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    // parseEnv reads only the name, handling comments and `export`. Given the value, it would
    // cut it at `#`, turn `\n` into a newline, and drop which quote it had.
    const name = line.slice(0, eq).trim();
    // Bun's parseEnv also splits a name at `:` or a lone `\r`, which would define new variables.
    if (/[:\r]/.test(name)) continue;
    const [key] = Object.keys(parseEnv(`${name}=`));
    // The first definition wins (parseEnv keeps the last): deploy/render.sh appends the defaults.
    if (key === undefined || key in vars) continue;
    let value = line.slice(eq + 1).trim();
    const quote = value[0];
    if (value.length > 1 && (quote === '"' || quote === "'") && value.endsWith(quote)) value = value.slice(1, -1);
    vars[key] = quote === "'" ? value : value.replace(/\$\{(\w+)\}/g, (_, name: string) => vars[name] ?? "");
  }
  return vars;
}
