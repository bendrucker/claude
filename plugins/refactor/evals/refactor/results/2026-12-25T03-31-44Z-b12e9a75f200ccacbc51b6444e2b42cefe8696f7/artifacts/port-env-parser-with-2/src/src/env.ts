import { parseEnv } from "node:util";

// parseEnv reads #, backslashes, and quotes as syntax. Env files here use them literally, so they are
// swapped for private-use characters first. Only a pair of quotes around the whole value is left for it.
const mask = (text: string) => text.replace(/[#\\"'`]/g, (c) => String.fromCharCode(0xe000 + c.charCodeAt(0)));
const unmask = (text: string) => text.replace(/[\ue000-\ue07f]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xe000));

/** Parse the text of an env file into variables. */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  // One line per call: parseEnv keeps the last of a repeated key, but the first must win here,
  // because deploy/render.sh appends the defaults after the service's own settings.
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith("#")) continue;
    const [, head, quote, body] = /^([^=]*=\s*)(["'])([\s\S]*)\2$/.exec(line) ?? [];
    const [entry] = Object.entries(parseEnv(quote ? mask(head) + quote + mask(body) + quote : mask(line)));
    if (!entry) continue;
    const key = unmask(entry[0]);
    if (key in vars) continue;
    const value = unmask(entry[1] as string);
    // Single-quoted values, closed or not, are not expanded.
    const literal = (quote ?? value[0]) === "'";
    vars[key] = literal ? value : value.replace(/\$\{(\w+)\}/g, (_, name: string) => vars[name] ?? "");
  }
  return vars;
}
