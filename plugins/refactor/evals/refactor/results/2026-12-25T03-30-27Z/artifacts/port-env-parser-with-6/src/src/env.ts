import { parseEnv } from "node:util";

/**
 * Parse the text of an env file into variables.
 *
 * `parseEnv` reads each line's name. Values are read here because our files need rules it doesn't have:
 * `#` and `\n` stay literal, and `${NAME}` expands except in single quotes.
 * The first definition wins, since deploy/render.sh appends the defaults after the service's own file.
 */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    // parseEnv only sees `NAME=`, so its value rules never apply. It can cut a name short (`A:` reads as `A`),
    // so skip the line unless the name comes back as written.
    const name = line.slice(0, eq).trim();
    const [key] = Object.keys(parseEnv(`${name}=`));
    if (key === undefined || !name.endsWith(key) || !/^(export\s+)?$/.test(name.slice(0, -key.length))) continue;
    if (key in vars) continue;
    const raw = line.slice(eq + 1).trim();
    const [, , quoted] = /^(["'])(.*)\1$/s.exec(raw) ?? [];
    const value = quoted ?? raw;
    vars[key] = raw.startsWith("'") ? value : value.replace(/\$\{(\w+)\}/g, (_, name: string) => vars[name] ?? "");
  }
  return vars;
}
