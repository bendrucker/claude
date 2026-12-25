// lib/strict.ts only knows kebab-case options, but the README and nightly.sh
// also use the camelCase spelling (--maxGap). Rewrite those to kebab-case.
export const kebabOptions = (argv: string[]): string[] =>
  argv.map((token) => token.replace(/^--[a-z][a-zA-Z0-9]*(?==|$)/, (name) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)));
