#!/usr/bin/env bun

import { basename, dirname, join } from "node:path";
import { z } from "zod";
import { decodeFile, decodeJson } from "../packages/decode/index";
import { readTracked, runCheck, tracked } from "./check";
import { isBuiltin, packageName, scanImports } from "./imports";

// Exit codes: 0 clean, VIOLATION_EXIT when undeclared dependencies are found.
// Anything else (bun exits 1 on uncaught errors) means the checker itself
// failed to run.
const VIOLATION_EXIT = 2;

const PackageJson = z.looseObject({
  workspaces: z.array(z.string()).optional(),
  dependencies: z.record(z.string(), z.string()).optional(),
  devDependencies: z.record(z.string(), z.string()).optional(),
  peerDependencies: z.record(z.string(), z.string()).optional(),
});

type PackageJson = z.infer<typeof PackageJson>;

function declaredPackages(pkg: PackageJson): Set<string> {
  return new Set([
    ...Object.keys(pkg.dependencies ?? {}),
    ...Object.keys(pkg.devDependencies ?? {}),
    ...Object.keys(pkg.peerDependencies ?? {}),
  ]);
}

/** Bare package specifiers a TypeScript source imports, keyed to their package. */
export function importedPackages(source: string): Set<string> {
  const packages = new Set<string>();
  for (const specifier of scanImports(source)) {
    if (specifier.startsWith(".") || specifier.startsWith("/") || isBuiltin(specifier)) {
      continue;
    }
    packages.add(packageName(specifier));
  }
  return packages;
}

/** The innermost workspace containing a file, which owns its dependencies. */
export function owningWorkspace(file: string, dirs: string[]): string {
  const owner = dirs
    .filter((dir) => dir !== "." && file.startsWith(`${dir}/`))
    .toSorted((a, b) => b.length - a.length)[0];
  return owner ?? ".";
}

/**
 * Workspace directories the root's `workspaces` globs resolve to.
 *
 * Bun expands each pattern to the matching directories that hold a
 * package.json and skips the rest, so a plugin without one is not a member.
 */
export function workspaceDirs(patterns: string[], manifests: string[]): string[] {
  const globs = patterns.map((pattern) => new Bun.Glob(pattern));
  return manifests
    .filter((file) => basename(file) === "package.json")
    .map((file) => dirname(file))
    .filter((dir) => dir !== "." && globs.some((glob) => glob.match(dir)));
}

/**
 * Plugin roots holding a package.json, each a package of its own.
 *
 * Plugins sit outside the root `workspaces`, so npm run inside one resolves
 * against that plugin alone and Renovate can keep its lockfile. Each installs
 * into its own `node_modules`, so its imports resolve against its own manifest.
 */
export function pluginRoots(manifests: string[]): string[] {
  return manifests
    .filter((file) => /^plugins\/[^/]+\/package\.json$/.test(file))
    .map((file) => dirname(file));
}

/**
 * Directories holding a package.json that no root workspace pattern matches
 * and that are not plugin roots.
 *
 * Such a directory resolves through the root's hoisted node_modules, so every
 * import under it would be checked against the root's declarations and an
 * undeclared one would pass.
 */
export function unlistedWorkspaces(manifests: string[], dirs: string[]): string[] {
  return manifests.map((file) => dirname(file)).filter((dir) => !dirs.includes(dir));
}

/**
 * Workspace directories under `.claude/`, which Claude Code protects from writes.
 *
 * Bun materializes a node_modules inside every workspace member, and Claude Code
 * denies writes under the active project's `.claude/` so an agent cannot rewrite
 * the skills and hooks governing it. A member there fails `bun install` with
 * "failed to symlink dependencies for package" and leaves its exclusive
 * dependencies uninstalled. Keep the code in `packages/` and point the skill at it.
 */
export function protectedWorkspaces(dirs: string[]): string[] {
  return dirs.filter((dir) => dir === ".claude" || dir.startsWith(".claude/"));
}

/**
 * Checks the files given, or every tracked source. A manifest among them widens
 * the check to every source in its workspace, since dropping a dependency can
 * break a file that did not change.
 */
export async function findViolations(changed: string[] = []): Promise<string[]> {
  const cwd = join(import.meta.dirname, "..");
  const [root, trackedManifests, sources] = await Promise.all([
    decodeFile(PackageJson, join(cwd, "package.json")),
    tracked("*package.json", cwd),
    tracked("*.ts", cwd),
  ]);

  // A manifest deleted locally but not yet staged no longer makes a workspace.
  const read = await Promise.all(
    trackedManifests.map(async (file) => ({ file, text: await readTracked(file, cwd) })),
  );
  const contents = new Map(
    read.flatMap(({ file, text }) => (text === null ? [] : [[file, text] as const])),
  );
  const manifests = [...contents.keys()];

  const dirs = [".", ...workspaceDirs(root.workspaces ?? [], manifests), ...pluginRoots(manifests)];
  const declared = new Map(
    dirs.map((dir) => {
      const file = join(dir, "package.json");
      const pkg = dir === "." ? root : decodeJson(PackageJson, contents.get(file) ?? "", file);
      return [dir, declaredPackages(pkg)] as const;
    }),
  );

  const widened = new Set(
    changed.filter((file) => basename(file) === "package.json").map((file) => dirname(file)),
  );
  const targets = new Set(changed);
  const inScope = (file: string): boolean =>
    changed.length === 0 || targets.has(file) || widened.has(owningWorkspace(file, dirs));

  // A mod imports only its own files and the engine-supplied `claude-code`.
  const files = sources.filter(
    (file) =>
      inScope(file) &&
      !file.endsWith(".d.ts") &&
      !/(^|\/)(fixtures\/|evals\/.*\/examples\/)/.test(file) &&
      !/^plugins\/[^/]+\/mod\//.test(file),
  );
  const scanned = await Promise.all(
    files.map(async (file) => {
      const source = await readTracked(file, cwd);
      return source === null
        ? null
        : { file, dir: owningWorkspace(file, dirs), imported: importedPackages(source) };
    }),
  );

  // Keyed by workspace and package so a dependency imported by twenty files in
  // one workspace reports once, naming the first file as the place to look.
  const violations = new Map<string, string>();
  for (const dir of unlistedWorkspaces(manifests, dirs)) {
    violations.set(
      `${dir}\0`,
      `${dir}: has a package.json but no root "workspaces" pattern matches it`,
    );
  }

  for (const dir of protectedWorkspaces(dirs)) {
    violations.set(
      `${dir}\0protected`,
      `${dir}: workspace under .claude/, where the sandbox denies the node_modules bun install writes; move to packages/`,
    );
  }

  for (const scan of scanned) {
    if (scan === null) {
      continue;
    }
    const packages = declared.get(scan.dir);
    if (packages === undefined) {
      continue;
    }

    for (const pkg of scan.imported) {
      if (packages.has(pkg) || packages.has(`@types/${pkg}`)) {
        continue;
      }
      const key = `${scan.dir}\0${pkg}`;
      if (!violations.has(key)) {
        violations.set(key, `${scan.dir}: missing dependency "${pkg}" (imported by ${scan.file})`);
      }
    }
  }

  return [...violations.values()].toSorted();
}

if (import.meta.main) {
  await runCheck(() => findViolations(process.argv.slice(2)), {
    stream: "stderr",
    indent: false,
    failureExit: VIOLATION_EXIT,
  });
}
