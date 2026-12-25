// Old parser on the original files (HEAD) against the new parser on the edited files, plus old on edited.
import { $ } from "bun";
import { isDeepStrictEqual } from "node:util";
import { readFileSync } from "node:fs";
import { parse as next } from "../../src/env";
import { parse as old } from "./old";

let ok = 0, total = 0;
const check = (name: string, before: string, after: string) => {
  total++;
  const want = old(before);
  if (isDeepStrictEqual(want, next(after)) && isDeepStrictEqual(want, old(after))) ok++;
  else console.log("DIFF", name);
};
for (const f of ["base", "api", "worker"]) check(f, await $`git show HEAD:config/${f}.env`.text(), readFileSync(`config/${f}.env`, "utf8"));
for (const s of ["api", "worker"]) check(`rendered-${s}`, readFileSync(`tmp/port-env/inputs/rendered-${s}.env`, "utf8"), await $`deploy/render.sh ${s}`.text());
const fixture = readFileSync("tmp/port-env/inputs/test-fixture.env", "utf8");
check("test-fixture", fixture, fixture);
console.log(`real inputs: ${ok}/${total} match`);
console.log("--- edge differences (input, old, new)");
for (const f of new Bun.Glob("*.env").scanSync("tmp/port-env/edge")) {
  const t = readFileSync(`tmp/port-env/edge/${f}`, "utf8");
  if (!isDeepStrictEqual(old(t), next(t))) console.log(JSON.stringify(t), JSON.stringify(old(t)), JSON.stringify(next(t)));
}
