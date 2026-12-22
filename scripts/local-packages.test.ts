import { expect, test } from "bun:test";
import type { z } from "zod";
import type { DependencyManifest } from "./local-packages";
import { localDependencies, localPackages } from "./local-packages";

const LOCALS = new Map([
  ["@bendrucker/claude-hooks", "packages/hooks"],
  ["@bendrucker/claude-decode", "packages/decode"],
]);

test.each<{ name: string; manifest: z.infer<typeof DependencyManifest>; expected: string[] }>([
  {
    name: "a runtime dependency on a local package",
    manifest: { dependencies: { "@bendrucker/claude-hooks": "0.1.0", zod: "^4.0.0" } },
    expected: ["packages/hooks"],
  },
  {
    name: "a devDependency counts too",
    manifest: { devDependencies: { "@bendrucker/claude-decode": "0.1.0" } },
    expected: ["packages/decode"],
  },
  { name: "registry packages only", manifest: { dependencies: { zod: "^4.0.0" } }, expected: [] },
  { name: "no dependencies", manifest: {}, expected: [] },
])("localDependencies: $name", ({ manifest, expected }) => {
  expect(localDependencies(manifest, LOCALS)).toEqual(expected);
});

test("localPackages maps every package under packages/ by its npm name", async () => {
  const locals = await localPackages();
  expect(locals.get("@bendrucker/claude-hooks")).toBe("packages/hooks");
  expect([...locals.values()].every((dir) => dir.startsWith("packages/"))).toBe(true);
});
