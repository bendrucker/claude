const formats = new Map<string, (text: string) => string[][]>();
export function registerFormat(name: string, parse: (text: string) => string[][]) {
  formats.set(name, parse);
}
export function parserFor(name: string) {
  const parse = formats.get(name);
  if (!parse) throw new Error(`unknown format: ${name}`);
  return parse;
}
