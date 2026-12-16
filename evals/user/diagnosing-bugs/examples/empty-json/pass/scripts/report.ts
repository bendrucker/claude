const proc = Bun.spawnSync(["bun", "src/check.ts", "--json"]);
if (!proc.success) throw new Error(`check failed (${proc.exitCode}): ${proc.stderr}`);
