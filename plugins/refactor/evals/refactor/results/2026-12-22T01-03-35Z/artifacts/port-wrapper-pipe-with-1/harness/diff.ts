// Differential harness for the report port: runs both sides through harness/side.sh on every
// corpus export and edge case, under each locale, and compares their output and exit status.
import { readdirSync } from "node:fs";

const side = (which: string, file: string, locale: string) => {
  const env = { ...process.env, LC_ALL: locale };
  const proc = Bun.spawnSync(["bash", "harness/side.sh", which, file], { stdout: "pipe", stderr: "pipe", env });
  return `${proc.stdout.toString("latin1")}exit ${proc.exitCode}`;
};

let failed = false;
for (const set of ["corpus", "edge"]) {
  const inputs = readdirSync(`harness/${set}`).filter((f) => f.endsWith(".csv")).toSorted();
  for (const locale of ["C", "C.UTF-8", "en_US.UTF-8"]) {
    let match = 0;
    for (const name of inputs) {
      const path = `harness/${set}/${name}`;
      if (side("old", path, locale) === side("new", path, locale)) match++;
      else console.log(`DIFF ${path} (${locale})`);
    }
    console.log(`MATCH ${match}/${inputs.length} ${set} (${locale})`);
    failed ||= match !== inputs.length;
  }
}
process.exit(failed ? 1 : 0);
