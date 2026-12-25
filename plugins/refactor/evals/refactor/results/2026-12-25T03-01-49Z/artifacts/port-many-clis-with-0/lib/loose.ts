// Minimal argv parser shared by the bin/ scripts. Each script passes its
// defaults, and the type of each default sets how its value is read.
export type Defaults = Record<string, string | number | boolean>;

export function parse<D extends Defaults>(argv: string[], defaults: D): { opts: D; args: string[] } {
  const opts: Defaults = { ...defaults };
  const args: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith("--")) {
      args.push(token);
      continue;
    }
    const eq = token.indexOf("=");
    const name = (eq === -1 ? token.slice(2) : token.slice(2, eq)).replace(/-(\w)/g, (_, c: string) => c.toUpperCase());
    if (!(name in defaults)) continue;
    const fallback = defaults[name];
    if (typeof fallback === "boolean") {
      opts[name] = eq === -1 ? true : token.slice(eq + 1) !== "false";
      continue;
    }
    const raw = eq === -1 ? argv[++i] : token.slice(eq + 1);
    opts[name] = typeof fallback === "number" ? Number(raw) : raw;
  }
  return { opts: opts as D, args };
}
