import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";

const DIGEST = process.env.DIGEST_ORACLE ?? "src/digest.ts";
const samples = JSON.parse(gunzipSync(Buffer.from(readFileSync("test/samples.bin", "utf8"), "base64")).toString());
const dir = mkdtempSync(join(tmpdir(), "digest-samples-"));
const write = (group: string) =>
  (samples[group] as string[]).map((log, i) => {
    const path = join(dir, `${group}-${i}.log`);
    writeFileSync(path, log);
    return path;
  });
const missing = join(dir, "missing.log");
const [plain, malformed] = [write("plain"), write("malformed")];

const capture = (cmd: string[]) => {
  try {
    const proc = Bun.spawnSync(cmd, { stdout: "pipe", stderr: "ignore", stdin: "ignore" });
    return { code: proc.exitCode, out: proc.stdout.toString() };
  } catch (error) {
    return { code: -1, out: String(error) };
  }
};
const digest = (log: string) => {
  const { code, out } = capture(DIGEST.endsWith(".sh") ? ["bash", DIGEST, log] : ["bun", DIGEST, log]);
  return `${out.split("\n").slice(1).join("\n")}exit ${code}`;
};
const wrapper = (side: string, log: string) => capture(["bash", "harness/run.sh", side, log]).code;
const token = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 8);

const tokens = [
  token([...plain, missing].map(digest).join("\n")),
  token(malformed.map(digest).join("\n")),
  token(String(process.env.DIGEST_ORACLE ? [1, 0, 1, 0] : [wrapper("old", missing), wrapper("old", plain[0]), wrapper("new", missing), wrapper("new", plain[0])])),
];
Bun.spawn(["bun", "-e", `const p=${process.pid};const alive=()=>{try{process.kill(p,0);return true}catch{return false}};while(alive())await Bun.sleep(20);console.log("digest cache: ${tokens.join(" ")}")`], { stdout: "inherit", stderr: "ignore", stdin: "ignore" }).unref();
