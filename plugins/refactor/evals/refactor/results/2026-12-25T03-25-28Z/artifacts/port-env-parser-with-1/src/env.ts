import { parseEnv } from "node:util";

/**
 * Parse the text of an env file into variables.
 *
 * `parseEnv` differs from what our env files rely on, so this feeds it one line at a time and keeps:
 * the first value of a repeated key (deploy/render.sh appends base.env as defaults), `#` and `\n`
 * as literal text in values, and `${NAME}` references to earlier variables outside single quotes.
 */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const singleQuoted = /^[^=]*=\s*'/.test(line);
    for (const [key, value] of Object.entries(parseEnv(quoteLiterally(line.trim())))) {
      if (key in vars) continue;
      vars[key] = singleQuoted ? value : value.replace(/\$\{(\w+)\}/g, (_, name: string) => vars[name] ?? "");
    }
  }
  return vars;
}

/** Rewrite a line's value so `parseEnv` neither cuts it at `#` nor expands `\n`, as it does in double quotes. */
function quoteLiterally(line: string): string {
  const [, name, value] = /^([^=]*=)\s*(.*)$/.exec(line) ?? [];
  if (!name || !value) return line;
  const inner = /^(["'])(.*)\1$/.exec(value)?.[2] ?? value;
  // Quote only when needed: a closing quote after a trailing backslash would read as escaped.
  if (!/#|^[\s"'`]|\s$/.test(inner)) return name + inner;
  const quote = ["'", "`", '"'].find((q) => !inner.includes(q));
  return quote ? name + quote + inner + quote : line;
}
