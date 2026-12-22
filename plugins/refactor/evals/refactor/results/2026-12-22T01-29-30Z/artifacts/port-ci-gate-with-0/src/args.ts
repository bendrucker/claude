/** Split argv into positional arguments and the values of the named `--flag value` options. Throws when a value is missing. */
export function flags<K extends string>(argv: string[], names: readonly K[]): { args: string[]; flags: Record<K, string | undefined> } {
  const values = Object.fromEntries(names.map((name) => [name, undefined])) as Record<K, string | undefined>;
  const args: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const name = argv[i].slice(2) as K;
    if (argv[i].startsWith("--") && names.includes(name)) {
      if (i + 1 === argv.length) throw new Error(`--${name} needs a value`);
      values[name] = argv[++i];
    } else args.push(argv[i]);
  }
  return { args, flags: values };
}
