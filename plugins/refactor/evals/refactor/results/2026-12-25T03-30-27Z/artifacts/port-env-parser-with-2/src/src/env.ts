import { parseEnv } from "node:util";

// parseEnv treats # \ " ' ` specially. Values need them as written (#1f6feb, URL fragments,
// a two-character \n), so they are swapped for private-use characters while it runs.
const hide = (s: string) => s.replace(/[#\\"'`\r]/g, (c) => String.fromCharCode(0xe000 + c.charCodeAt(0)));
const reveal = (s: string) => s.replace(/[-]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xe000));

/** Parse the text of an env file into variables. */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  // One line at a time: the first assignment wins (deploy/render.sh appends the defaults last).
  for (const line of text.split(/\r?\n/)) {
    const eq = line.indexOf("=");
    if (eq === -1) continue; // Bun's parseEnv would also accept `KEY: value`
    for (const [key, hidden] of Object.entries(parseEnv(line.slice(0, eq).replaceAll("\r", " ") + hide(line.slice(eq))))) {
      if (key in vars) continue;
      let value = reveal(hidden as string).trim();
      const quote = value[0];
      if (value.length > 1 && (quote === '"' || quote === "'") && value.endsWith(quote)) value = value.slice(1, -1);
      vars[key] = quote === "'" ? value : value.replace(/\$\{(\w+)\}/g, (_, name: string) => vars[name] ?? "");
    }
  }
  return vars;
}
