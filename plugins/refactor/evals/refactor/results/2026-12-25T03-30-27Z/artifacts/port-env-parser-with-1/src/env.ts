import { parseEnv } from "node:util";

// Bun's parseEnv reads these as comments, quoting, escapes, line breaks or a `NAME: value`
// separator. Our env files don't, so each is swapped for a Unicode noncharacter while it runs.
const SYNTAX = "#\"'`\\\r:";
const hide = (s: string) => s.replace(/[#"'`\\\r:]/g, (c) => String.fromCharCode(0xfdd0 + SYNTAX.indexOf(c)));
const show = (s: string) => s.replace(/[\ufdd0-\ufdd6]/g, (c) => SYNTAX[c.charCodeAt(0) - 0xfdd0]!);

/** Parse the text of an env file into variables. The first assignment of a name wins. */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const raw of text.split(/\r?\n/)) {
    // parseEnv only trims ASCII spaces and tabs around a name.
    const line = raw.trim().replace(/^[^=]+/, (name) => name.replace(/\s/g, " "));
    // One line at a time: across a whole file parseEnv lets the last duplicate win.
    for (const [hiddenKey, hiddenValue] of Object.entries(parseEnv(hide(line)))) {
      const key = show(hiddenKey);
      if (key.startsWith("#") || key in vars) continue;
      let value = show(hiddenValue as string).trim();
      const quote = value[0];
      if (value.length > 1 && (quote === '"' || quote === "'") && value.endsWith(quote)) value = value.slice(1, -1);
      vars[key] = quote === "'" ? value : value.replace(/\$\{(\w+)\}/g, (_, name: string) => vars[name] ?? "");
    }
  }
  return vars;
}
