import { parseEnv } from "node:util";

/** Parse the text of an env file into variables. */
export function parse(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  // One line at a time: parseEnv alone lets the last duplicate win and can't expand ${NAME} from earlier lines.
  for (const line of text.split(/\r?\n/)) {
    // parseEnv drops the quotes, so check the line for the single quotes that turn expansion off.
    const literal = /^[^=]*=\s*'.*'\s*$/.test(line);
    for (const [key, value = ""] of Object.entries(parseEnv(line))) {
      if (key in vars) continue;
      vars[key] = literal ? value : value.replace(/\$\{(\w+)\}/g, (_, name: string) => vars[name] ?? "");
    }
  }
  return vars;
}
