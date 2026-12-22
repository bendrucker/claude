#!/usr/bin/env bun

import { join } from "node:path";
import { $ } from "bun";
import { Command } from "@commander-js/extra-typings";
import { z } from "zod";
import { decodeFile } from "../packages/decode/index";
import { loadPlugins } from "../packages/marketplace/index";
import { readTracked, runCheck, tracked } from "./check";
import { localDependencies, localPackages } from "./local-packages";

/**
 * Lockfile names Claude Code accepts, in the order it checks them.
 *
 * It installs a plugin's dependencies at install and update time only when the
 * plugin root holds both a `package.json` and one of these, and skips a plugin
 * that has the manifest alone without logging anything. Yarn and pnpm lockfiles
 * are excluded upstream because their resolution hooks bypass `--ignore-scripts`.
 */
const LOCKFILES = ["bun.lock", "bun.lockb", "npm-shrinkwrap.json", "package-lock.json"] as const;

/**
 * The lockfile this script generates.
 *
 * Claude Code runs the matched lockfile's package manager from the user's PATH
 * with no fallback to the other, so npm reaches installers that lack bun.
 */
const GENERATED = "package-lock.json";

const Manifest = z.looseObject({
  dependencies: z.record(z.string(), z.string()).optional(),
  devDependencies: z.record(z.string(), z.string()).optional(),
});
type Manifest = z.infer<typeof Manifest>;

const Lockfile = z.looseObject({
  packages: z.record(z.string(), Manifest).optional(),
});

interface PluginPackage {
  name: string;
  dir: string;
  manifest: Manifest;
}

/** Local plugins with a manifest at their root, whether or not it declares runtime dependencies. */
async function pluginPackages(): Promise<PluginPackage[]> {
  const plugins = await loadPlugins();
  const packages = await Promise.all(
    plugins.map(async ({ name, dir }) => {
      if (dir === undefined) {
        return null;
      }
      const path = join(dir, "package.json");
      if (!(await Bun.file(path).exists())) {
        return null;
      }
      return { name, dir, manifest: await decodeFile(Manifest, path) };
    }),
  );
  return packages
    .filter((entry) => entry !== null)
    .toSorted((a, b) => a.name.localeCompare(b.name));
}

function hasRuntimeDependencies(manifest: Manifest): boolean {
  return Object.keys(manifest.dependencies ?? {}).length > 0;
}

/**
 * Manifests below a plugin root, which the cache install never reaches.
 *
 * Claude Code installs from the plugin root alone. In the checkout a nested
 * manifest still resolves, because the root `workspaces` declaration hoists
 * every member into one `node_modules` at the repo root, so the gap only shows
 * up once the plugin is cached and its scripts fail on an unresolved import.
 * Eval harnesses are exempt: they run from the checkout and never ship.
 */
export function nestedManifests(manifests: string[]): string[] {
  return manifests
    .flatMap((file) => {
      const segments = file.split("/");
      // The pathspec that collects these matches any path ending in the name, so
      // a `dev-package.json` beside a skill would otherwise read as a manifest.
      if (segments.at(-1) !== "package.json") {
        return [];
      }
      if (segments[0] !== "plugins" || segments.length <= 3) {
        return [];
      }
      if (segments.includes("evals")) {
        return [];
      }
      return [
        `${segments[1]}: ${file} sits below the plugin root, where Claude Code never installs it`,
      ];
    })
    .toSorted();
}

async function existingLockfile(dir: string): Promise<string | null> {
  for (const name of LOCKFILES) {
    // oxlint-disable-next-line no-await-in-loop -- the first match wins, mirroring the order Claude Code resolves them in.
    if (await Bun.file(join(dir, name)).exists()) {
      return name;
    }
  }
  return null;
}

/**
 * Regenerates a plugin's lockfile in place.
 *
 * Plugins sit outside the root `workspaces`, so npm resolves against the plugin
 * alone, as Renovate's does, and keeps every unchanged dependency at its pin.
 */
async function generate(plugin: PluginPackage): Promise<void> {
  await $`npm install --package-lock-only --ignore-scripts --no-audit --no-fund`
    .cwd(plugin.dir)
    .quiet();
}

type LockPackages = Record<string, Manifest>;

/**
 * A lockfile's `packages` map, keyed `""` for the plugin itself, or null when unreadable.
 *
 * Other formats, such as `bun.lock`, satisfy Claude Code, so they report
 * presence without a staleness verdict.
 */
async function lockPackages(dir: string, lockfile: string): Promise<LockPackages | null> {
  if (lockfile !== "package-lock.json" && lockfile !== "npm-shrinkwrap.json") {
    return null;
  }
  const lock = await decodeFile(Lockfile, join(dir, lockfile));
  return lock.packages ?? {};
}

/**
 * A manifest's dependency ranges as one comparable string.
 *
 * Each entry carries the field it came from, so moving a package between
 * `dependencies` and `devDependencies` reads as drift the way `npm ci` sees it.
 */
export function ranges(manifest: Manifest): string {
  const entries: [string, string, string][] = [];
  for (const [name, range] of Object.entries(manifest.dependencies ?? {})) {
    entries.push(["prod", name, range]);
  }
  for (const [name, range] of Object.entries(manifest.devDependencies ?? {})) {
    entries.push(["dev", name, range]);
  }
  return JSON.stringify(entries.toSorted((a, b) => a[1].localeCompare(b[1])));
}

/**
 * How a plugin's lockfile state breaks the cache install, or null when it holds.
 *
 * Missing and stale fail differently upstream: no lockfile skips the install
 * silently, while a lockfile disagreeing with `package.json` fails `npm ci`,
 * which refuses to re-resolve under a frozen install.
 */
export function violation(
  name: string,
  lockfile: string | null,
  pinnedRanges: Manifest | null,
  manifest: Manifest,
): string | null {
  if (lockfile === null) {
    return hasRuntimeDependencies(manifest)
      ? `${name}: declares dependencies with no lockfile, so the install is skipped`
      : null;
  }
  if (pinnedRanges !== null && ranges(pinnedRanges) !== ranges(manifest)) {
    return `${name}: ${lockfile} disagrees with package.json, so the install fails`;
  }
  return null;
}

/**
 * Declared dependencies the lockfile resolves no entry for, which `npm ci` reports as missing.
 *
 * The lockfile's root ranges can agree with package.json while these entries
 * are missing.
 */
export function unresolved(
  name: string,
  packages: LockPackages | null,
  manifest: Manifest,
): string | null {
  if (packages === null) {
    return null;
  }
  const missing = [
    ...Object.keys(manifest.dependencies ?? {}),
    ...Object.keys(manifest.devDependencies ?? {}),
  ]
    .filter((dependency) => !(`node_modules/${dependency}` in packages))
    .toSorted();
  return missing.length === 0
    ? null
    : `${name}: lockfile resolves no entry for ${missing.join(", ")}, so the install fails`;
}

/**
 * How a plugin's install would pull in its devDependencies, or null when it omits them.
 */
export function devInstalled(
  name: string,
  manifest: Manifest,
  npmrc: string | null,
): string | null {
  if (Object.keys(manifest.devDependencies ?? {}).length === 0) {
    return null;
  }
  const omitted = (npmrc ?? "")
    .split("\n")
    .some((line) => /^\s*omit(\[\])?\s*=\s*dev\s*$/.test(line));
  return omitted
    ? null
    : `${name}: declares devDependencies without omit=dev in .npmrc, so npm ci installs them`;
}

const check = new Command("check").action(async () => {
  await runCheck(
    async () => {
      const [plugins, manifests] = await Promise.all([
        pluginPackages(),
        tracked("plugins/*package.json", join(import.meta.dirname, "..")),
      ]);
      const violations = await Promise.all(
        plugins.map(async (plugin) => {
          const lockfile = await existingLockfile(plugin.dir);
          const packages = lockfile === null ? null : await lockPackages(plugin.dir, lockfile);
          return [
            violation(plugin.name, lockfile, packages?.[""] ?? null, plugin.manifest),
            unresolved(plugin.name, packages, plugin.manifest),
            lockfile === null
              ? null
              : devInstalled(plugin.name, plugin.manifest, await readTracked(".npmrc", plugin.dir)),
          ];
        }),
      );

      return {
        header: [
          "Claude Code installs a plugin's dependencies when it caches the plugin, but only",
          "from a package.json at the plugin root with a lockfile beside it. Hoist a nested",
          "manifest into its plugin root, then run `bun run plugin-lockfiles generate`. A plugin",
          "with devDependencies also ships a `.npmrc` holding `omit=dev`:",
          "",
        ],
        violations: [
          ...violations.flat().filter((entry) => entry !== null),
          ...nestedManifests(manifests),
        ],
      };
    },
    { success: "Every plugin declares its dependencies at its root and ships a lockfile" },
  );
});

const generateCommand = new Command("generate")
  .description("Write a package-lock.json for each plugin that declares dependencies.")
  .argument("[plugins...]")
  .option("--force", "Regenerate lockfiles that are already present and current")
  .action(async (requested, flags) => {
    const selected = new Set(requested);
    const plugins = (await pluginPackages()).filter(
      (plugin) =>
        hasRuntimeDependencies(plugin.manifest) &&
        (selected.size === 0 || selected.has(plugin.name)),
    );

    for (const plugin of plugins) {
      // oxlint-disable-next-line no-await-in-loop -- npm resolves against the registry, and a serial run keeps the printed progress in order.
      const lockfile = await existingLockfile(plugin.dir);
      if (lockfile !== null && flags.force !== true) {
        // oxlint-disable-next-line no-await-in-loop -- see above.
        const packages = await lockPackages(plugin.dir, lockfile);
        const root = packages?.[""] ?? null;
        if (
          root === null ||
          (ranges(root) === ranges(plugin.manifest) &&
            unresolved(plugin.name, packages, plugin.manifest) === null)
        ) {
          console.log(`= ${plugin.name} (${lockfile} is current)`);
          continue;
        }
      }
      // oxlint-disable-next-line no-await-in-loop -- see above.
      await generate(plugin);
      console.log(`+ ${plugin.name}/${GENERATED}`);
    }
  });

/**
 * Installs each plugin's dependencies from its lockfile into its own `node_modules`.
 *
 * Plugins sit outside the root `workspaces` so that npm, run inside one by
 * Renovate, resolves against that plugin alone and keeps its lockfile itself.
 * The root install therefore never reaches them, and this runs as its
 * `postinstall`. It mirrors the cache install: `npm ci` from the lockfile with
 * no lifecycle scripts, plus the devDependencies the tests import, which each
 * plugin's `.npmrc` omits for a cached install.
 */
async function install(
  plugin: PluginPackage,
  lockfile: string,
  force: boolean,
  locals: string[],
): Promise<string | null> {
  // npm ci deletes and re-extracts node_modules on every run, so a stamp of the
  // lockfile it installed keeps a repeat `bun install` from paying for that.
  const lock = await Bun.file(join(plugin.dir, lockfile)).text();
  const digest = new Bun.CryptoHasher("sha256").update(lock).digest("hex");
  const stamp = Bun.file(join(plugin.dir, "node_modules", INSTALL_STAMP));
  if (!force && locals.length === 0 && (await stamp.exists()) && (await stamp.text()) === digest) {
    return null;
  }
  const flags = ["--include=dev", "--ignore-scripts", "--no-audit", "--no-fund"];
  const ci = await npm(plugin, ["ci", ...flags]);
  if (ci !== null) {
    return ci;
  }
  if (locals.length === 0) {
    await Bun.write(stamp, digest);
    return null;
  }
  // `--install-links` packs each directory the way `npm publish` would, and
  // `--no-save` leaves package.json and the lockfile as Renovate wrote them.
  // No stamp, so the next plain install puts the published versions back.
  const root = join(import.meta.dirname, "..");
  return npm(plugin, [
    "install",
    "--no-save",
    "--install-links",
    ...flags,
    ...locals.map((dir) => join(root, dir)),
  ]);
}

async function npm(plugin: PluginPackage, args: string[]): Promise<string | null> {
  const proc = Bun.spawn(["npm", ...args], { cwd: plugin.dir, stdout: "pipe", stderr: "pipe" });
  const [code, stderr] = await Promise.all([proc.exited, new Response(proc.stderr).text()]);
  return code === 0 ? null : `${plugin.name}: npm ${args[0]} exited ${code}\n${stderr.trim()}`;
}

const INSTALL_CONCURRENCY = 6;
const INSTALL_STAMP = ".plugin-lockfiles-installed";

const installCommand = new Command("install")
  .description("Install each plugin's dependencies from its lockfile with npm ci.")
  .argument("[plugins...]")
  .option("--force", "Reinstall plugins whose node_modules already match their lockfile")
  .option(
    "--local-packages",
    "Replace each dependency on a package under packages/ with its checkout, as CI tests it",
  )
  .action(async (requested, flags) => {
    if (
      process.env.npm_lifecycle_event === "postinstall" &&
      process.env.SKIP_PLUGIN_INSTALL === "1"
    ) {
      console.log("Skipping plugin dependencies (SKIP_PLUGIN_INSTALL=1)");
      return;
    }
    const selected = new Set(requested);
    const locals = flags.localPackages === true ? await localPackages() : new Map<string, string>();
    const queue: { plugin: PluginPackage; lockfile: string; locals: string[] }[] = [];
    for (const plugin of await pluginPackages()) {
      // oxlint-disable-next-line no-await-in-loop -- one stat per plugin, before any install starts.
      const lockfile = await existingLockfile(plugin.dir);
      if ((selected.size === 0 || selected.has(plugin.name)) && lockfile !== null) {
        queue.push({ plugin, lockfile, locals: localDependencies(plugin.manifest, locals) });
      }
    }
    const failures: string[] = [];
    const worker = async (): Promise<void> => {
      for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
        // oxlint-disable-next-line no-await-in-loop -- each worker installs one plugin at a time.
        const failure = await install(
          next.plugin,
          next.lockfile,
          flags.force === true,
          next.locals,
        );
        if (failure !== null) {
          failures.push(failure);
        }
      }
    };
    const total = queue.length;
    await Promise.all(Array.from({ length: INSTALL_CONCURRENCY }, worker));
    if (failures.length > 0) {
      console.error(failures.toSorted().join("\n\n"));
      process.exit(1);
    }
    console.log(
      `Plugin dependencies are current for ${total} ${total === 1 ? "plugin" : "plugins"}`,
    );
  });

export const program = new Command("plugin-lockfiles")
  .description(
    "Manage the lockfiles Claude Code needs to install plugin dependencies. It installs them when it caches a plugin, but only when the plugin root holds a lockfile beside package.json, and skips a plugin without one silently. `generate` writes those lockfiles, `install` runs `npm ci` in each plugin, `check` fails when one is missing, disagrees with package.json, lacks an entry for a declared dependency, or when a manifest sits below the plugin root where the install never reaches it.",
  )
  .addCommand(check)
  .addCommand(generateCommand)
  .addCommand(installCommand)
  .action(() => {
    program.help();
  });

if (import.meta.main) {
  await program.parseAsync();
}
