// The strict parser plus the spellings the league's docs, cron jobs, and config
// already rely on. Typos and garbage are still errors.
//
// - `--maxAge` works as well as `--max-age`.
// - Flags take `=true` and `=false`, and the last one wins.
// - `num` and `whole` read any finite number JavaScript does (`1.5e3`) and
//   ignore surrounding whitespace, such as the CR from a CRLF config file.
import { Command, StrictError } from "./strict";

export const num = (value: string): number => {
  const n = Number(value);
  if (!value.trim() || !Number.isFinite(n)) throw new StrictError(`${JSON.stringify(value)} is not a number`);
  return n;
};

export const whole = (value: string): number => {
  const n = num(value);
  if (!Number.isInteger(n)) throw new StrictError(`${JSON.stringify(value)} is not a whole number`);
  return n;
};

const camel = (name: string) => name.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());

export class Cli extends Command {
  #long = new Map<string, string>();
  #flags = new Set<string>();

  override option(...spec: Parameters<Command["option"]>): this {
    super.option(...spec);
    this.#declare(spec[0]);
    return this;
  }

  override flag(...spec: Parameters<Command["flag"]>): this {
    super.flag(...spec);
    this.#flags.add(this.#declare(spec[0]));
    return this;
  }

  override parse(argv: string[]): ReturnType<Command["parse"]> {
    const on = new Set<string>();
    const out: string[] = [];
    for (let i = 0; i < argv.length; i++) {
      const token = argv[i];
      if (token === "--") {
        out.push(...argv.slice(i));
        break;
      }
      const eq = token.indexOf("=");
      const name = token.startsWith("--") ? this.#long.get(token.slice(2, eq === -1 ? undefined : eq)) : undefined;
      if (!name) {
        out.push(token);
        continue;
      }
      const value = eq === -1 ? "" : token.slice(eq);
      if (!this.#flags.has(name)) {
        out.push(`--${name}${value}`);
        // The next token is this option's value, whatever it looks like.
        if (eq === -1 && i + 1 < argv.length) out.push(argv[++i]);
      } else if (eq === -1 || value === "=true") on.add(name);
      else if (value === "=false") on.delete(name);
      else out.push(`--${name}${value}`);
    }
    return super.parse([...[...on].map((name) => `--${name}`), ...out]);
  }

  #declare(spec: string): string {
    const name = spec.slice(2).split(" ")[0];
    this.#long.set(name, name).set(camel(name), name);
    return name;
  }
}
