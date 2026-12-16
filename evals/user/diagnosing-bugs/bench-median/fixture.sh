#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
echo "/.*" >> .git/info/exclude
git config user.name "Ben Drucker"
git config user.email bvdrucker@gmail.com
git config commit.gpgsign false
mkdir -p src/plugins scripts
cat > package.json <<'JSON'
{ "name": "server", "type": "module", "scripts": { "start": "bun src/start.ts", "bench": "bun scripts/bench.ts" } }
JSON
cat > config.json <<'JSON'
{ "port": 8080, "plugins": ["auth", "metrics", "cache"] }
JSON
cat > src/start.ts <<'TS'
type Plugin = { name: string; setup(): void };

const config = await Bun.file(new URL("../config.json", import.meta.url)).json();
const plugins: Plugin[] = [];
for (const name of config.plugins as string[]) {
  const mod = await import(`./plugins/${name}.ts`);
  plugins.push(mod.default);
}
for (const plugin of plugins) plugin.setup();
console.log(`ready on :${config.port} with ${plugins.map((p) => p.name).join(", ")}`);
if (!process.argv.includes("--ready")) setInterval(() => {}, 1 << 30);
TS
for p in auth metrics cache; do
cat > "src/plugins/$p.ts" <<TS
export default { name: "$p", setup() {} };
TS
done
cat > scripts/bench.ts <<'TS'
// Startup gate: median time to "ready" must stay under the budget.
const BUDGET_MS = 500;
const RUNS = 7;

type Stats = { median: number; max: number };

function summarize(samples: number[]): Stats | undefined {
  if (samples.length === 0) return undefined;
  const sorted = samples.toSorted((a, b) => a - b);
  return { median: sorted[Math.floor(sorted.length / 2)], max: sorted.at(-1)! };
}

const samples: number[] = [];
for (let i = 0; i < RUNS; i++) {
  const t0 = performance.now();
  const proc = Bun.spawnSync(["bun", "src/start.ts", "--ready"]);
  const ms = performance.now() - t0;
  if (proc.stdout.toString().startsWith("ready")) samples.push(ms);
}

const stats = summarize(samples) as Stats;
if (stats.median > BUDGET_MS) {
  console.error(`bench: median ${Math.round(stats.median)}ms over budget ${BUDGET_MS}ms`);
  process.exit(1);
}
console.log(`bench: median ${Math.round(stats.median)}ms (budget ${BUDGET_MS}ms) ok`);
TS
git add -A && git commit -qm "server: plugin loader and startup bench"
cat > src/plugins/telemetry.ts <<'TS'
export default { name: "telemetry", setup() {} };
TS
git rm -q src/plugins/metrics.ts
git add -A && git commit -qm "plugins: replace metrics with telemetry"
