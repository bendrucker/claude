// Strict argv parser: unknown options, malformed values, and missing or extra
// arguments are errors.
//
//   const { opts, args } = new Command("standings")
//     .argument("<file>")
//     .option("--top <n>", "rows to print", int, 10)
//     .option("--format <name>", "output format", oneOf("text", "csv"), "text")
//     .flag("--dry-run", "print the plan only")
//     .parse(process.argv.slice(2));
//
// Options are kebab-case on the command line and camelCase in `opts`
// (`opts.dryRun`); the camelCase spelling (`--dryRun`) is accepted on the
// command line too. `<name>` arguments are required and checked for you,
// `[name]` arguments are optional and take the fallback passed to
// `argument`. A parse error prints `error: <message>` and the usage line to
// stderr and exits 1. Call `exitOverride()` to get a thrown `StrictError`
// instead.

export class StrictError extends Error {}

type Parser = (value: string) => unknown;

interface Opt {
  long: string;
  key: string;
  takesValue: boolean;
  parse?: Parser;
  fallback: unknown;
  description: string;
}

interface Arg {
  name: string;
  required: boolean;
  fallback?: string;
}

const camel = (name: string) => name.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());

// Numeric values may carry surrounding whitespace (a CRLF config file leaves a
// trailing \r), as Number() allows.
export const int: Parser = (value) => {
  if (!/^[+-]?\d+$/.test(value.trim())) throw new StrictError(`'${value}' is not an integer`);
  return Number(value);
};

export const number: Parser = (value) => {
  if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(value.trim())) throw new StrictError(`'${value}' is not a number`);
  return Number(value);
};

export const oneOf =
  (...choices: string[]): Parser =>
  (value) => {
    if (!choices.includes(value)) throw new StrictError(`'${value}' is not one of ${choices.join(", ")}`);
    return value;
  };

export class Command {
  #opts: Opt[] = [];
  #args: Arg[] = [];
  #throw = false;

  constructor(readonly name: string) {}

  argument(spec: string, fallback?: string): this {
    const match = /^(<|\[)([\w-]+)(>|\])$/.exec(spec);
    if (!match) throw new Error(`bad argument spec: ${spec}`);
    this.#args.push({ name: match[2], required: match[1] === "<", fallback });
    return this;
  }

  option(spec: string, description: string, parse?: Parser, fallback?: unknown): this {
    const match = /^--([a-z][a-z0-9-]*) <[\w-]+>$/.exec(spec);
    if (!match) throw new Error(`bad option spec: ${spec}`);
    this.#opts.push({ long: match[1], key: camel(match[1]), takesValue: true, parse, fallback, description });
    return this;
  }

  flag(spec: string, description: string): this {
    const match = /^--([a-z][a-z0-9-]*)$/.exec(spec);
    if (!match) throw new Error(`bad flag spec: ${spec}`);
    this.#opts.push({ long: match[1], key: camel(match[1]), takesValue: false, fallback: false, description });
    return this;
  }

  exitOverride(): this {
    this.#throw = true;
    return this;
  }

  usage(): string {
    const args = this.#args.map((a) => (a.required ? `<${a.name}>` : `[${a.name}]`));
    return `usage: ${this.name} [options] ${args.join(" ")}`.trimEnd();
  }

  help(): string {
    const lines = this.#opts.map((o) => `  --${o.long}${o.takesValue ? " <value>" : ""}  ${o.description}`);
    return [this.usage(), "", "options:", ...lines].join("\n");
  }

  // oxlint-disable-next-line no-explicit-any
  parse(argv: string[]): { opts: Record<string, any>; args: string[] } {
    try {
      return this.#parse(argv);
    } catch (error) {
      if (this.#throw || !(error instanceof StrictError)) throw error;
      console.error(`error: ${error.message}`);
      console.error(this.usage());
      process.exit(1);
    }
  }

  #parse(argv: string[]) {
    const opts: Record<string, unknown> = Object.fromEntries(this.#opts.map((o) => [o.key, o.fallback]));
    const args: string[] = [];
    let rest = false;
    for (let i = 0; i < argv.length; i++) {
      const token = argv[i];
      if (rest || !token.startsWith("-") || token === "-") {
        args.push(token);
        continue;
      }
      if (token === "--") {
        rest = true;
        continue;
      }
      if (token === "--help" || token === "-h") {
        console.log(this.help());
        process.exit(0);
      }
      const eq = token.indexOf("=");
      const long = eq === -1 ? token.slice(2) : token.slice(2, eq);
      // `--min-games` and its camelCase spelling `--minGames` name the same option.
      const opt = token.startsWith("--") ? this.#opts.find((o) => o.long === long || o.key === long) : undefined;
      if (!opt) throw new StrictError(`unknown option '${eq === -1 ? token : token.slice(0, eq)}'`);
      if (!opt.takesValue) {
        if (eq !== -1) throw new StrictError(`option '--${opt.long}' does not take a value`);
        opts[opt.key] = true;
        continue;
      }
      const raw = eq === -1 ? argv[++i] : token.slice(eq + 1);
      if (raw === undefined) throw new StrictError(`option '--${opt.long}' needs a value`);
      try {
        opts[opt.key] = opt.parse ? opt.parse(raw) : raw;
      } catch (error) {
        if (error instanceof StrictError) throw new StrictError(`option '--${opt.long}': ${error.message}`);
        throw error;
      }
    }
    if (args.length > this.#args.length) throw new StrictError(`too many arguments (expected ${this.#args.length})`);
    this.#args.forEach((arg, i) => {
      if (args[i] !== undefined) return;
      if (arg.required) throw new StrictError(`missing required argument '${arg.name}'`);
      if (arg.fallback !== undefined) args[i] = arg.fallback;
    });
    return { opts, args };
  }
}
