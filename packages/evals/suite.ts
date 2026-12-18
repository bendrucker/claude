import { globSync } from "node:fs";
import { dirname, join, normalize, resolve } from "node:path";
import { parse } from "yaml";
import { z } from "zod";
import { listCases, RESULT_GLOB, readCase } from "./layout";
import { siblingLinks } from "./wrap";

/** Where native suites live, relative to the repo root. */
export const SUITE_GLOBS = ["plugins/*/evals/*", "evals/user/*"];

/** Where `evals/native/run.ts` writes each suite's runs, relative to the repo root. */
export const RESULT_GLOBS = SUITE_GLOBS.map((s) => `${s}/${RESULT_GLOB}`);

/** Optional `suite.yaml` beside the case directories. */
export const SuiteFile = z.object({
  /** Gated tools the cases need, passed to `--allow-tools`. */
  allow_tools: z.array(z.string()).default([]),
  judge_model: z.string().default("claude-sonnet-5-5"),
  /** `--ablation` default, `none` for a suite whose without arm has nothing to measure. */
  ablation: z.enum(["with-without", "none"]).optional(),
  /** Repo-relative paths a scaffold reads, such as `packages/eval-stubs`, staged from the working tree. */
  stage: z.array(z.string()).default([]),
  /** Paths in each run's working directory copied to `<output>/artifacts/<run>/`, for a `score` script. */
  collect: z.array(z.string()).default([]),
  /** Repo paths injected at session start beside the plugins the cases load, read from the working tree. */
  context: z.array(z.string()).default([]),
  /** Artifacts that are not a plugin, wrapped into one by `wrap.ts`. */
  wrap: z
    .object({
      name: z.string().default("user"),
      skills: z.array(z.string()).default([]),
      agents: z.array(z.string()).default([]),
      context: z.array(z.string()).default([]),
    })
    .optional(),
  /** Graders in `<suite>/graders/`, each mapped to the case-name globs it joins. */
  graders: z
    .record(
      z.string(),
      z.union([z.string(), z.array(z.string())]).transform((v) => [v].flat()),
    )
    .default({}),
});
export type SuiteFile = z.output<typeof SuiteFile>;

export async function readSuite(dir: string): Promise<SuiteFile> {
  const file = Bun.file(join(dir, "suite.yaml"));
  return SuiteFile.parse((await file.exists()) ? parse(await file.text()) : {});
}

const PluginManifest = z.object({ dependencies: z.array(z.string()).default([]) });

/**
 * Adds the plugins that repo-relative plugin directories declare as `dependencies`,
 * transitively. A dependency names a sibling plugin directory. The runner loads each case
 * plugin inline and reports one whose dependency is not also inline as `dependency-unsatisfied`,
 * so it never loads.
 */
export async function withDependencies(repo: string, plugins: string[]): Promise<string[]> {
  const seen = new Set<string>();
  let next = plugins;
  while (next.length > 0) {
    const fresh = [...new Set(next)].filter((p) => !seen.has(p));
    for (const p of fresh) {
      seen.add(p);
    }
    // oxlint-disable-next-line no-await-in-loop -- each level's plugins come from the last
    const deps = await Promise.all(fresh.map((p) => dependencies(repo, p)));
    next = deps.flat();
  }
  return [...seen].toSorted();
}

const Marketplace = z.object({ name: z.string() });

/** The name of the marketplace the repo publishes, when it has one. */
async function ownMarketplace(repo: string): Promise<string | undefined> {
  const file = Bun.file(join(repo, ".claude-plugin/marketplace.json"));
  return (await file.exists()) ? Marketplace.parse(await file.json()).name : undefined;
}

/** The plugin's declared dependencies, split into names from the repo's marketplace and from another. */
async function declared(
  repo: string,
  plugin: string,
): Promise<{ own: string[]; foreign: string[] }> {
  const manifest = Bun.file(join(repo, plugin, ".claude-plugin/plugin.json"));
  if (!(await manifest.exists())) {
    return { own: [], foreign: [] };
  }
  const { dependencies: deps } = PluginManifest.parse(await manifest.json());
  const marketplace = await ownMarketplace(repo);
  const own: string[] = [];
  const foreign: string[] = [];
  for (const dep of deps) {
    const [name = dep, from] = dep.split("@");
    (from === undefined || from === marketplace ? own : foreign).push(name);
  }
  return { own, foreign };
}

/** Repo-relative directories of the plugin's dependencies, leaving out ones from another marketplace. */
async function dependencies(repo: string, plugin: string): Promise<string[]> {
  const { own } = await declared(repo, plugin);
  return Promise.all(
    own.map(async (name) => {
      const dep = join(dirname(plugin), name);
      if (!(await Bun.file(join(repo, dep, ".claude-plugin/plugin.json")).exists())) {
        throw new Error(`${plugin} depends on ${name}, but ${dep} is not a plugin`);
      }
      return dep;
    }),
  );
}

/** Names of the plugins from another marketplace that the given plugin directories depend on. */
export async function foreignDependencies(repo: string, plugins: string[]): Promise<string[]> {
  const found = await Promise.all(plugins.map(async (p) => (await declared(repo, p)).foreign));
  return [...new Set(found.flat())].toSorted();
}

/** Repo-relative plugin directories a case lists, as written in its `case.yaml`. */
export async function listedPlugins(repo: string, suite: string, name: string): Promise<string[]> {
  const { plugins } = await readCase(join(repo, suite), name);
  return plugins.map((p) => normalize(join(suite, name, p)));
}

/** Repo-relative plugin directories the suite's cases load, with their dependencies. */
export async function casePlugins(repo: string, suite: string): Promise<string[]> {
  const names = await listCases(join(repo, suite));
  const lists = await Promise.all(names.map((n) => listedPlugins(repo, suite, n)));
  return withDependencies(repo, [...new Set(lists.flat())]);
}

/** Maps each case in a suite directory to the tags its case.yaml declares. */
export async function loadTags(suite: string): Promise<Map<string, string[]>> {
  const names = await listCases(suite);
  const entries = await Promise.all(
    names.map(async (name) => [name, (await readCase(suite, name)).tags] as const),
  );
  return new Map(entries);
}

export interface Suite {
  /** Repo-relative suite directory. */
  dir: string;
  /** Whether a `.local-only` file keeps the suite out of CI, as for a corpus-derived suite. */
  localOnly: boolean;
}

/** Every native suite under a repo root: a directory holding a `<case>/case.yaml`, sorted. */
export function findSuites(root: string): Suite[] {
  const base = resolve(root);
  const dirs = SUITE_GLOBS.flatMap((g) => globSync(`${g}/*/case.yaml`, { cwd: base })).map((file) =>
    dirname(dirname(file)),
  );
  return [...new Set(dirs)].toSorted().map((dir) => ({
    dir,
    localOnly: globSync(".local-only", { cwd: join(base, dir) }).length > 0,
  }));
}

/**
 * Every native run's `aggregate-result.json` under a repo root, sorted. A `-regraded`
 * directory from `regrade.ts` carries its source run's cost, so it is left out.
 */
export function resultFiles(root: string): string[] {
  const base = resolve(root);
  return RESULT_GLOBS.flatMap((pattern) => globSync(pattern, { cwd: base }))
    .filter((path) => !path.endsWith("-regraded/aggregate-result.json"))
    .map((path) => join(base, path))
    .toSorted();
}

/** Files outside a wrapped skill that it links to, which `wrap.ts` copies in beside it. */
async function skillSiblings(repo: string, skill: string): Promise<string[]> {
  const files = globSync("**/*.md", { cwd: join(repo, skill) });
  const links = await Promise.all(
    files.map(async (f) =>
      siblingLinks(skill, join(skill, f), await Bun.file(join(repo, skill, f)).text()),
    ),
  );
  return links.flat();
}

/** Repo paths a suite's scores depend on: the suite, the plugins its cases load, and what it wraps. */
export async function suiteInputs(repo: string, suite: string): Promise<string[]> {
  const { wrap, context } = await readSuite(join(repo, suite));
  const wrapped =
    wrap === undefined
      ? []
      : [
          ...wrap.skills,
          ...(await Promise.all(wrap.skills.map((s) => skillSiblings(repo, s)))).flat(),
          ...wrap.agents,
          ...wrap.context,
        ];
  return [...new Set([suite, ...(await casePlugins(repo, suite)), ...wrapped, ...context])];
}

const within = (path: string, input: string) => path === input || path.startsWith(`${input}/`);

/** The suites CI may run whose inputs hold any of the changed paths, skipping local-only suites. */
export async function selectSuites(repo: string, changed: string[]): Promise<string[]> {
  const all = findSuites(repo)
    .filter((s) => !s.localOnly)
    .map((s) => s.dir);
  const hit = await Promise.all(
    all.map(async (suite) => {
      const paths = await suiteInputs(repo, suite);
      return changed.some((c) => paths.some((p) => within(c, p)));
    }),
  );
  return all.filter((_, i) => hit[i]);
}
