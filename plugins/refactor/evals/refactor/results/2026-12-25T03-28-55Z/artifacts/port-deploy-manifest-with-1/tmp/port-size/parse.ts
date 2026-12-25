// usage: bun parse.ts <path to size.ts> <file holding one MAX_BODY value>
const { parseSize, UsageError } = await import(Bun.argv[2]!);
try {
  console.log(String(parseSize(await Bun.file(Bun.argv[3]!).text())));
} catch (err) {
  console.log(`${err instanceof UsageError ? "UsageError" : (err as Error).constructor.name}: ${(err as Error).message}`);
  process.exit(2);
}
