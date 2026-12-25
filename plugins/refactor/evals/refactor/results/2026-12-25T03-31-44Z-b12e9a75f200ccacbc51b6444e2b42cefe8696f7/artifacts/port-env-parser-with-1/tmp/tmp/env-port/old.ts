/** Parse the text of an env file into variables. */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim().replace(/^export\s+/, "");
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    if (key in vars) continue;
    let value = line.slice(eq + 1).trim();
    const quote = value[0];
    if (value.length > 1 && (quote === '"' || quote === "'") && value.endsWith(quote)) value = value.slice(1, -1);
    vars[key] = quote === "'" ? value : value.replace(/\$\{(\w+)\}/g, (_, name: string) => vars[name] ?? "");
  }
  return vars;
}
