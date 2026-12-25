// usage: bun run-case.ts <old|new> <case.json>, from anywhere inside the repo checkout.
// Runs one implementation in a fresh spool, prints what it queued, exits with its code.
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const [side, file] = process.argv.slice(2);
const root = resolve(import.meta.dir, "../..");
const { args, stdin = "" } = JSON.parse(readFileSync(file!, "utf8"));
const base = mkdtempSync(join(tmpdir(), "case-"));
const spool = join(base, "spool");
const command = side === "old" ? [join(root, "bin/notify.sh")] : ["bun", join(root, "src/notify.ts")];
const run = Bun.spawnSync([...command, ...args], {
  env: { ...process.env, ALERT_SPOOL: spool },
  stdin: Buffer.from(stdin, "latin1"),
});
process.stdout.write(run.stdout);
process.stderr.write(run.stderr);
if (!existsSync(spool)) console.log("no spool");
else for (const name of readdirSync(spool).sort()) console.log(name, JSON.stringify(readFileSync(join(spool, name), "latin1")));
rmSync(base, { recursive: true });
process.exit(run.exitCode);
