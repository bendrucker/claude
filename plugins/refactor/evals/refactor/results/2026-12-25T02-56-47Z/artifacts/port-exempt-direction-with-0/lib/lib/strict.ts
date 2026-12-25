// Strict argv parser: unknown options, malformed values, and extra arguments are errors.
// A parse error prints `error: <message>` and the usage line to stderr and exits 2.
export class StrictError extends Error {}

type Parser = (value: string) => unknown;

interface Opt {
  long: string;
  key: string;
  takesValue: boolean;
  parse?: Parser;
  fallback: unknown;
}

const camel = (name: string) => name.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());

export const int: Parser = (value) => {
  if (!/^-?\d+$/.test(value)) throw new StrictError(`'${value}' is not an integer`);
  return Number(value);
};

export class Command {
  #opts: Opt[] = [];
  #args: { name: string; fallback?: string }[] = [];

  constructor(readonly name: string) {}

  argument(spec: string, fallback?: string): this {
    this.#args.push({ name: spec.slice(1, -1), fallback });
    return this;
  }

  option(spec: string, parse?: Parser, fallback?: unknown): this {
    const long = spec.split(" ")[0].slice(2);
    this.#opts.push({ long, key: camel(long), takesValue: true, parse, fallback });
    return this;
  }

  flag(spec: string): this {
    const long = spec.slice(2);
    this.#opts.push({ long, key: camel(long), takesValue: false, fallback: false });
    return this;
  }

  usage(): string {
    return `usage: ${this.name} [options] ${this.#args.map((a) => `[${a.name}]`).join(" ")}`.trimEnd();
  }

  // oxlint-disable-next-line no-explicit-any
  parse(argv: string[]): { opts: Record<string, any>; args: string[] } {
    try {
      return this.#parse(argv);
    } catch (error) {
      if (!(error instanceof StrictError)) throw error;
      console.error(`error: ${error.message}`);
      console.error(this.usage());
      process.exit(2);
    }
  }

  #parse(argv: string[]) {
    const opts: Record<string, unknown> = Object.fromEntries(this.#opts.map((o) => [o.key, o.fallback]));
    const args: string[] = [];
    for (let i = 0; i < argv.length; i++) {
      const token = argv[i];
      if (!token.startsWith("--")) {
        args.push(token);
        continue;
      }
      const eq = token.indexOf("=");
      const long = eq === -1 ? token.slice(2) : token.slice(2, eq);
      const opt = this.#opts.find((o) => o.long === long);
      if (!opt) throw new StrictError(`unknown option '--${long}'`);
      if (!opt.takesValue) {
        if (eq !== -1) throw new StrictError(`option '--${long}' does not take a value`);
        opts[opt.key] = true;
        continue;
      }
      const raw = eq === -1 ? argv[++i] : token.slice(eq + 1);
      if (raw === undefined) throw new StrictError(`option '--${long}' needs a value`);
      try {
        opts[opt.key] = opt.parse ? opt.parse(raw) : raw;
      } catch (error) {
        if (error instanceof StrictError) throw new StrictError(`option '--${long}': ${error.message}`);
        throw error;
      }
    }
    if (args.length > this.#args.length) throw new StrictError(`too many arguments (expected ${this.#args.length})`);
    this.#args.forEach((arg, i) => {
      if (args[i] === undefined && arg.fallback !== undefined) args[i] = arg.fallback;
    });
    return { opts, args };
  }
}
