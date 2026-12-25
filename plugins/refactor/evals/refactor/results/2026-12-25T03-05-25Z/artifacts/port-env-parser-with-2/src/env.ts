import { parseEnv } from "node:util";

/** Parse the text of an env file into variables. */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    // One line at a time: parseEnv lets the last duplicate win, but deploy/render.sh appends defaults.
    const [key] = Object.keys(parseEnv(line));
    if (key === undefined || key in vars) continue;
    // Not parseEnv's value: it cuts at "#", decodes "\n" in double quotes, and hides the quote style.
    let value = line.slice(line.indexOf("=") + 1).trim();
    const quote = value[0];
    if (value.length > 1 && (quote === '"' || quote === "'") && value.endsWith(quote)) value = value.slice(1, -1);
    vars[key] = quote === "'" ? value : value.replace(/\$\{(\w+)\}/g, (_, name: string) => vars[name] ?? "");
  }
  return vars;
}
