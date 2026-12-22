import { dirname, join } from "node:path";
import { z } from "zod";
import { decodeJson } from "../packages/decode/index";
import { readTracked, tracked } from "./check";

export const DependencyManifest = z.looseObject({
  name: z.string().optional(),
  dependencies: z.record(z.string(), z.string()).optional(),
  devDependencies: z.record(z.string(), z.string()).optional(),
});

/** Each package under `packages/`, keyed by its npm name, mapped to its directory. */
export async function localPackages(): Promise<Map<string, string>> {
  const cwd = join(import.meta.dirname, "..");
  const manifests = await tracked("packages/*/package.json", cwd);
  const entries = await Promise.all(
    manifests.map(async (file) => {
      const text = await readTracked(file, cwd);
      const name = text === null ? undefined : decodeJson(DependencyManifest, text, file).name;
      return name === undefined ? null : ([name, dirname(file)] as const);
    }),
  );
  return new Map(entries.filter((entry) => entry !== null));
}

/** Directories of the `packages/` a manifest depends on, which the checkout builds from source. */
export function localDependencies(
  manifest: z.infer<typeof DependencyManifest>,
  locals: Map<string, string>,
): string[] {
  return [
    ...Object.keys(manifest.dependencies ?? {}),
    ...Object.keys(manifest.devDependencies ?? {}),
  ]
    .flatMap((name) => {
      const dir = locals.get(name);
      return dir === undefined ? [] : [dir];
    })
    .toSorted();
}
