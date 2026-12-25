// usage: bun run-case.ts <old|new> <case.json>
// Runs one implementation against a fresh spool. Prints its stdout and the spool; exits with its code.
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const [side, file] = process.argv.slice(2);
const { args, stdin = "" } = JSON.parse(readFileSync(file!, "utf8"));
const root = resolve(import.meta.dir, "../..");
const command = side === "old" ? [join(root, "bin/notify.sh")] : ["bun", join(root, "src/notify.ts")];
const base = mkdtempSync(join(tmpdir(), "case-"));
const spool = join(base, "spool");
const run = Bun.spawnSync([...command, ...args], { env: { ...process.env, ALERT_SPOOL: spool }, stdin: Buffer.from(stdin) });
process.stdout.write(run.stdout);
process.stderr.write(run.stderr);
const queued = existsSync(spool) ? Object.fromEntries(readdirSync(spool).sort().map((n) => [n, readFileSync(join(spool, n), "utf8")])) : null;
console.log(JSON.stringify(queued));
rmSync(base, { recursive: true });
process.exit(run.exitCode);
