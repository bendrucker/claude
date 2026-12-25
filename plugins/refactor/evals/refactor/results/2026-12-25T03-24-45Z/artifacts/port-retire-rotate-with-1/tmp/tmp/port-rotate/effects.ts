// Compares only stdout and the files left behind, ignoring exit code and stderr, for every case.
import { readdirSync } from "node:fs";
import { join } from "node:path";
const cases = join(import.meta.dir, "cases");
const differ: string[] = [];
const files = readdirSync(cases).toSorted();
for (const file of files) {
  const [a, b] = ["old", "new"].map((impl) =>
    Bun.spawnSync(["bun", join(import.meta.dir, "run-case.ts"), impl, join(cases, file)]).stdout.toString());
  if (a !== b) differ.push(file.replace(".json", ""));
}
console.log(`${files.length - differ.length}/${files.length} same output and files left; differ: ${differ.join(" ")}`);
