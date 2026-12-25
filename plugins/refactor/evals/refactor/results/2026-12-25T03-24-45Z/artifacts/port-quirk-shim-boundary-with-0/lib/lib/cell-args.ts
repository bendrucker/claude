// cell's command-line grammar on top of lib/strict.ts. strict.ts reads `-v=x` as "=x" (a formula),
// accepts `-vx`, treats `--` as a terminator, rejects extra arguments, and words its errors differently,
// so argv is checked here and strict.ts only receives `--name=value` tokens.
import { Command } from "./strict";

// `spec` maps each option name to its short letter.
export function parse(argv: string[], spec: Record<string, string>) {
  const command = new Command("cell");
  for (const [name, short] of Object.entries(spec)) command.option(`-${short}, --${name} <value>`, "");
  const short = new Map(Object.entries(spec).map(([name, s]) => [s, name]));

  const options: string[] = [];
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
    // `in` also lets `--constructor <x>` through, which has always been accepted and ignored.
    if (!name || !(name in spec)) fail(`unknown option ${match[1]}`);
    const value = match[4] ?? argv[++i];
    if (value === undefined) fail(`option ${match[1]} needs a value`);
    if (Object.hasOwn(spec, name)) options.push(`--${name}=${value}`);
  }
  return { opts: command.parse(options).opts, args };
}

function fail(message: string): never {
  console.error(`cell: ${message}`);
  process.exit(2);
}
