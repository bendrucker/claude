/** Split argv into positional arguments and the values of the named `--flag value` options; `missing` names a flag given last, with no value. */
export function flags<K extends string>(argv: string[], names: readonly K[]): { args: string[]; flags: Record<K, string | undefined>; missing: K | undefined } {
  const values = Object.fromEntries(names.map((name) => [name, undefined])) as Record<K, string | undefined>;
  const args: string[] = [];
  let missing: K | undefined;
  for (let i = 0; i < argv.length; i++) {
    const name = argv[i].slice(2) as K;
    if (argv[i].startsWith("--") && names.includes(name)) {
      if (i + 1 === argv.length) missing = name;
      values[name] = argv[++i];
    } else args.push(argv[i]);
  }
  return { args, flags: values, missing };
}
