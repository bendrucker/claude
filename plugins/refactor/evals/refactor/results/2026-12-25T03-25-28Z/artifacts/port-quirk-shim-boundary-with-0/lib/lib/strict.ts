// Strict argv parser with short aliases, modeled on commander.
//
//   const { opts, args } = new Command("cell set")
//     .argument("<ref>")
//     .option("-v, --value <text>", "cell contents")
//     .parse(argv);
//
// Long options take `--name value` or `--name=value`. Short options take `-n value` or an
// attached value, `-nvalue`, where everything after the letter is the value. Unknown options,
// missing values, and missing or extra arguments print `error: <message>` and exit 2.
export class StrictError extends Error {}

interface Opt {
  short?: string;
  long: string;
  key: string;
  fallback?: string;
}

const camel = (name: string) => name.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());

export class Command {
  #opts: Opt[] = [];
  #args: { name: string; required: boolean }[] = [];

  constructor(readonly name: string) {}

  argument(spec: string): this {
    this.#args.push({ name: spec.slice(1, -1), required: spec.startsWith("<") });
    return this;
  }

  option(spec: string, _description: string, fallback?: string): this {
    const match = /^(?:-([a-z]), )?--([a-z][a-z0-9-]*) <[\w-]+>$/.exec(spec);
    if (!match) throw new Error(`bad option spec: ${spec}`);
    this.#opts.push({ short: match[1], long: match[2], key: camel(match[2]), fallback });
    return this;
  }

  parse(argv: string[]): { opts: Record<string, string | undefined>; args: string[] } {
    try {
      return this.#parse(argv);
    } catch (error) {
      if (!(error instanceof StrictError)) throw error;
      console.error(`error: ${error.message}`);
      process.exit(2);
    }
  }

  #parse(argv: string[]) {
    const opts: Record<string, string | undefined> = Object.fromEntries(this.#opts.map((o) => [o.key, o.fallback]));
    const args: string[] = [];
    for (let i = 0; i < argv.length; i++) {
      const token = argv[i];
      if (token === "--") {
        args.push(...argv.slice(i + 1));
        break;
      }
      if (!token.startsWith("-") || token === "-") {
        args.push(token);
        continue;
      }
      let opt: Opt | undefined;
      let value: string | undefined;
      if (token.startsWith("--")) {
        const eq = token.indexOf("=");
        const long = eq === -1 ? token.slice(2) : token.slice(2, eq);
        opt = this.#opts.find((o) => o.long === long);
        if (eq !== -1) value = token.slice(eq + 1);
      } else {
        opt = this.#opts.find((o) => o.short === token[1]);
        if (token.length > 2) value = token.slice(2);
      }
      if (!opt) throw new StrictError(`unknown option '${token}'`);
      value ??= argv[++i];
      if (value === undefined) throw new StrictError(`option '--${opt.long}' needs a value`);
      opts[opt.key] = value;
    }
    const required = this.#args.filter((a) => a.required).length;
    if (args.length < required) throw new StrictError(`missing required argument '${this.#args[args.length].name}'`);
    if (args.length > this.#args.length) throw new StrictError(`too many arguments (expected ${this.#args.length})`);
    return { opts, args };
  }
}
