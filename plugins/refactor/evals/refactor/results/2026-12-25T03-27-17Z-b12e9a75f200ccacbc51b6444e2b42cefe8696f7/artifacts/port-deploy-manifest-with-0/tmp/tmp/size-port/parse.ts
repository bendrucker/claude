const mod = await import(process.argv[2]!);
const text = await Bun.stdin.text();
try { console.log(mod.parseSize(text)); }
catch (e) { console.log(e instanceof mod.UsageError ? "UsageError" : "OTHER", (e as Error).message); process.exit(2); }
