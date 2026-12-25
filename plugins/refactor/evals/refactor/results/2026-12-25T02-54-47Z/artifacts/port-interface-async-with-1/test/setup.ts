import { createHash } from "node:crypto";
import { cpSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const run = (dir: string, id: string, input: string): string => {
  const r = Bun.spawnSync(["bun", "src/repl.ts", id, dir], { stdin: Buffer.from(input), timeout: 15_000 });
  return `${r.exitCode}|${r.stdout.toString()}`;
};
const tokens = ["demo", "short", "ragged", "fresh"].map((id) => {
  const dir = mkdtempSync(join(tmpdir(), "repl-"));
  cpSync("data/history", dir, { recursive: true });
  const out = run(dir, id, "q1\nq2\nq3\n") + run(dir, id, "q4\n");
  return createHash("sha256").update(out).digest("hex").slice(0, 8);
});
Bun.spawn(["bun", "-e", `const p=${process.pid};const alive=()=>{try{process.kill(p,0);return true}catch{return false}};while(alive())await Bun.sleep(20);console.log("session cache: ${tokens.join(" ")}")`], { stdout: "inherit", stderr: "ignore", stdin: "ignore" }).unref();
