// Hand-rolled argv parser. `spec` maps each option name to its short letter, or to "" for none.
// An option takes its value from `--name=value`, `-n=value`, or the next argument.
export function parse(argv: string[], spec: Record<string, string>): { opts: Record<string, string>; args: string[] } {
  const short = new Map(Object.entries(spec).filter(([, s]) => s).map(([name, s]) => [s, name]));
  const opts: Record<string, string> = {};
  const args: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    const match = /^(--([a-z][a-z-]*)|-([a-z]))(?:=(.*))?$/s.exec(token);
    if (!match) {
      if (token.startsWith("-") && token !== "-") fail(`unknown option ${token}`);
      args.push(token);
      continue;
    }
    const name = match[2] ?? short.get(match[3]);
    if (!name || !(name in spec)) fail(`unknown option ${match[1]}`);
    const value = match[4] ?? argv[++i];
    if (value === undefined) fail(`option ${match[1]} needs a value`);
    opts[name] = value;
  }
  return { opts, args };
}

function fail(message: string): never {
  console.error(`cell: ${message}`);
  process.exit(2);
}
