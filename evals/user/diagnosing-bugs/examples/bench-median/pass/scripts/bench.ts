const proc = Bun.spawnSync(["bun", "src/start.ts", "--ready"]);
if (proc.exitCode !== 0) throw new Error(`startup failed (${proc.exitCode}): ${proc.stderr}`);
