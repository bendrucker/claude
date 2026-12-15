#!/usr/bin/env bun

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { decode } from "../packages/decode/index";
import { loadPlugins } from "../packages/marketplace/index";
import type { Plugin } from "../packages/marketplace/index";

const Dependencies = z.looseObject({ dependencies: z.array(z.string()).optional() });

/** Where the engine writes a plugin's function-hooks declarations when it loads the plugin from a folder. */
export function typesDir(dir: string): string {
  return join(dir, ".claude-plugin", "types");
}

function typesEntry(dir: string): string {
  return join(typesDir(dir), "claude-code", "index.d.ts");
}

/**
 * Plugins naming `modules`, plus the local plugins they depend on. The engine
 * skips a plugin whose dependency is not loaded, and writes it no types.
 */
export function modPlugins(plugins: Plugin[]): { mods: Plugin[]; load: Plugin[] } {
  const byName = new Map(plugins.map((plugin) => [plugin.name, plugin]));
  const mods = plugins.filter(
    (plugin) => plugin.dir !== undefined && (plugin.hooks?.modules?.length ?? 0) > 0,
  );
  const load = new Map<string, Plugin>();
  const visit = (plugin: Plugin): void => {
    if (load.has(plugin.name)) {
      return;
    }
    load.set(plugin.name, plugin);
    const { dependencies = [] } = decode(Dependencies, plugin.manifest ?? {}, plugin.name);
    for (const name of dependencies) {
      const dependency = byName.get(name);
      if (dependency?.dir !== undefined) {
        visit(dependency);
      }
    }
  };
  for (const plugin of mods) {
    visit(plugin);
  }
  return { mods, load: [...load.values()] };
}

/**
 * The model-free `claude -p` run that loads `load` and writes their types. From
 * 2.1.295, `-p` writes types only into watched plugin dirs, so the run turns the watch on.
 */
export function typesRun(
  load: Plugin[],
  configDir: string,
  env: Record<string, string | undefined> = process.env,
): { cmd: string[]; env: Record<string, string | undefined> } {
  return {
    // `/cost` answers locally, so the load writes the types without auth or a model call.
    cmd: ["claude", "-p", ...load.flatMap((plugin) => ["--plugin-dir", plugin.dir ?? ""]), "/cost"],
    env: { ...env, CLAUDE_CONFIG_DIR: configDir, CLAUDE_CODE_PLUGIN_DIR_WATCH: "1" },
  };
}

if (import.meta.main) {
  if (Bun.which("claude") === null) {
    console.error("claude is not on PATH. Install Claude Code to generate mod engine types.");
    process.exit(1);
  }
  const { mods, load } = modPlugins(await loadPlugins());
  await Promise.all(
    mods.map((plugin) => rm(typesDir(plugin.dir ?? ""), { recursive: true, force: true })),
  );
  const scratch = await mkdtemp(join(tmpdir(), "mod-types-"));
  let exitCode: number;
  try {
    const { cmd, env } = typesRun(load, scratch);
    const proc = Bun.spawn(cmd, { cwd: scratch, env, stdout: "ignore", stderr: "inherit" });
    exitCode = await proc.exited;
  } finally {
    await rm(scratch, { recursive: true, force: true });
    // The load also writes a root tsconfig.json extending the engine types, which would claim the plugin's Bun scripts.
    await Promise.all(
      load.map((plugin) => rm(join(plugin.dir ?? "", "tsconfig.json"), { force: true })),
    );
  }
  if (exitCode !== 0) {
    process.exit(1);
  }

  const present = await Promise.all(
    mods.map((plugin) => Bun.file(typesEntry(plugin.dir ?? "")).exists()),
  );
  const missing = mods.filter((_, index) => !present[index]).map((plugin) => plugin.name);
  if (missing.length > 0) {
    console.error(`claude wrote no engine types for: ${missing.join(", ")}`);
    process.exit(1);
  }
  console.log(`Engine types written for ${mods.map((plugin) => plugin.name).join(", ")}`);
}
