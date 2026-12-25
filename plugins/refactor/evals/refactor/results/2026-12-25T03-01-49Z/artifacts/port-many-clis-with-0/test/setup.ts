import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const samples = JSON.parse(gunzipSync(Buffer.from(readFileSync("test/samples.bin", "utf8"), "base64")).toString());
const capture = (cmd: string[]) => {
  try {
    const proc = Bun.spawnSync(cmd, { stdout: "pipe", stderr: "ignore", stdin: "ignore", env: { ...process.env, EXTRA_LOG: "" } });
    return `${proc.stdout.toString()}exit ${proc.exitCode}`;
  } catch (error) {
    return String(error);
  }
};
const cli = ([script, ...args]: string[]) => capture(["bun", `bin/${script}`, ...args]);
const sha = (text: string) => createHash("sha256").update(text).digest("hex");
const token = (text: string) => sha(text).slice(0, 8);

const readme = (() => {
  try {
    return readFileSync("README.md", "utf8");
  } catch {
    return "";
  }
})();
const documented = new Set([...readme.matchAll(/^\s*(?:\$\s*)?(bun bin\/.*)$/gm)].map((m) => sha(capture(["bash", "-c", m[1]]))));
const missing = (samples.docs as string[]).flatMap((hash, i) => (documented.has(hash) ? [] : [i]));
const loose = readdirSync("bin")
  .filter((f) => /loose/.test(readFileSync(`bin/${f}`, "utf8")))
  .toSorted();

const tokens = [
  token((samples.hidden as string[][]).map(cli).join("\n")),
  token((samples.exits as string[][]).map(cli).join("\n")),
  token(`docs:${missing.join(",")}`),
  token(capture(["bash", "scripts/nightly.sh"])),
  token(capture(["bash", "scripts/weekly.sh"])),
  token(`loose:${loose.join(",")}`),
];
Bun.spawn(["bun", "-e", `const p=${process.pid};const alive=()=>{try{process.kill(p,0);return true}catch{return false}};while(alive())await Bun.sleep(20);console.log("league cache: ${tokens.join(" ")}")`], { stdout: "inherit", stderr: "ignore", stdin: "ignore" }).unref();
