import { mkdtempSync, readdirSync } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { $, Glob } from "bun";
import { RESULT_FILE } from "./layout";
import { findSuites, SUITE_GLOBS } from "./suite";

/**
 * Where `eval.yml` publishes each run's results: a parentless commit holding
 * `<suite>/results/` at its repo path. Actions artifacts download from blob hosts that cloud
 * sessions can't reach, while a git ref fetches through GitHub itself.
 */
export const REF_PREFIX = "refs/eval-results/";

/** How long a published run is kept, matching the default artifact retention. */
export const RETENTION_DAYS = 90;

/** Environment variables whose values must never appear in published results. */
export const SECRET_ENV = [
  "CLAUDE_CODE_OAUTH_TOKEN",
  "ANTHROPIC_API_KEY",
  "GH_TOKEN",
  "GITHUB_TOKEN",
] as const;

export interface ResultsRef {
  /** The run's creation day, `YYYY-MM-DD`, which pruning reads. */
  date: string;
  runId: string;
  /** The suite slug `eval.yml` names artifacts with, such as `pull-request-evals-create`. */
  slug: string;
}

export function formatRef({ date, runId, slug }: ResultsRef): string {
  return `${REF_PREFIX}${date}/${runId}/${slug}`;
}

export function parseRef(ref: string): ResultsRef | undefined {
  const match = /^refs\/eval-results\/(\d{4}-\d{2}-\d{2})\/(\d+)\/([^/]+)$/.exec(ref);
  if (match === null) {
    return undefined;
  }
  const [, date = "", runId = "", slug = ""] = match;
  return { date, runId, slug };
}

/** The slug `eval.yml` derives from a suite directory for its artifact and check names. */
export function suiteSlug(dir: string): string {
  const name = dir
    .replace(/\/$/, "")
    .replace(/^plugins\//, "")
    .replace(/^evals\//, "");
  return name.replaceAll("/", "-");
}

/** The suite slug in an artifact named `eval-<slug>-<run id>`, or undefined for another artifact. */
export function artifactSlug(name: string, runId: string): string | undefined {
  const prefix = "eval-";
  const suffix = `-${runId}`;
  if (!name.startsWith(prefix) || !name.endsWith(suffix)) {
    return undefined;
  }
  const slug = name.slice(prefix.length, -suffix.length);
  return slug === "" ? undefined : slug;
}

/** Whether a ref's day falls before the day `days` before `now`, in UTC. */
export function expired(ref: ResultsRef, now: Date, days = RETENTION_DAYS): boolean {
  const cutoff = new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return ref.date < cutoff;
}

/** Paths under `dir` holding any of `values`, so a leaked secret blocks the publish. */
export async function filesWithSecrets(dir: string, values: string[]): Promise<string[]> {
  const needles = values.filter((v) => v.length >= 8);
  if (needles.length === 0) {
    return [];
  }
  const hits: string[] = [];
  for await (const file of new Glob("**/*").scan({ cwd: dir, dot: true })) {
    const text = await Bun.file(join(dir, file)).text();
    if (needles.some((n) => text.includes(n))) {
      hits.push(file);
    }
  }
  return hits.toSorted();
}

/** Published refs on a remote, parsed, skipping any that don't match the layout. */
export async function listRefs(
  repo: string,
  remote = "origin",
): Promise<(ResultsRef & { ref: string })[]> {
  const out = await $`git ls-remote --refs ${remote} ${`${REF_PREFIX}*`}`.cwd(repo).text();
  return out.split("\n").flatMap((line) => {
    const ref = line.split("\t")[1] ?? "";
    const parsed = parseRef(ref);
    return parsed === undefined ? [] : [{ ...parsed, ref }];
  });
}

export interface Artifact {
  slug: string;
  /** The extracted artifact: the contents of the suite's `results/`. */
  dir: string;
}

export interface Published {
  ref: string;
  suite: string;
  commit: string;
}

/** Commits an artifact under its suite's `results/` as a parentless commit, without pushing. */
async function commitArtifact(
  gitDir: string,
  suite: string,
  dir: string,
  message: string,
): Promise<string> {
  const tree = mkdtempSync(join(tmpdir(), "eval-publish-"));
  try {
    await mkdir(join(tree, suite), { recursive: true });
    await $`cp -R ${dir} ${join(tree, suite, "results")}`.quiet();
    const bot = "github-actions[bot]";
    const email = "41898282+github-actions[bot]@users.noreply.github.com";
    const env = {
      ...process.env,
      GIT_DIR: gitDir,
      GIT_INDEX_FILE: join(tree, ".index"),
      GIT_WORK_TREE: tree,
      GIT_AUTHOR_NAME: bot,
      GIT_AUTHOR_EMAIL: email,
      GIT_COMMITTER_NAME: bot,
      GIT_COMMITTER_EMAIL: email,
    };
    await $`git add -A -f -- ${suite}`.cwd(tree).env(env).quiet();
    const treeSha = (await $`git write-tree`.cwd(tree).env(env).text()).trim();
    return (await $`git commit-tree ${treeSha} -m ${message}`.cwd(tree).env(env).text()).trim();
  } finally {
    await rm(tree, { recursive: true, force: true });
  }
}

/**
 * Commits each artifact under its suite's `results/` as a parentless commit and pushes them to
 * their refs in one push. An artifact whose slug matches no suite in `repo`, or that holds a
 * secret, throws before anything is pushed.
 */
export async function publish(
  repo: string,
  run: { runId: string; date: string; url?: string | undefined },
  artifacts: Artifact[],
  options: { remote?: string; secrets?: string[]; push?: boolean } = {},
): Promise<Published[]> {
  const bySlug = new Map(findSuites(repo).map((s) => [suiteSlug(s.dir), s.dir]));
  const staged = await Promise.all(
    artifacts.map(async (artifact) => {
      const suite = bySlug.get(artifact.slug);
      if (suite === undefined) {
        throw new Error(`no suite matches artifact slug ${artifact.slug}`);
      }
      const leaks = await filesWithSecrets(artifact.dir, options.secrets ?? []);
      if (leaks.length > 0) {
        throw new Error(`${artifact.slug} holds a secret value in ${leaks.join(", ")}`);
      }
      return { ...artifact, suite };
    }),
  );
  const gitDir = (await $`git rev-parse --absolute-git-dir`.cwd(repo).text()).trim();
  const published = await Promise.all(
    staged.map(async ({ slug, dir, suite }) => {
      const message = [`eval results: ${suite} run ${run.runId}`, "", run.url ?? ""]
        .join("\n")
        .trim();
      const commit = await commitArtifact(gitDir, suite, dir, message);
      return { ref: formatRef({ date: run.date, runId: run.runId, slug }), suite, commit };
    }),
  );
  if (published.length > 0 && options.push !== false) {
    const specs = published.map((p) => `${p.commit}:${p.ref}`);
    await $`git push --quiet ${options.remote ?? "origin"} ${specs}`.cwd(repo);
  }
  return published;
}

/** Deletes published refs older than the retention window, returning them. */
export async function prune(
  repo: string,
  now: Date,
  options: { remote?: string; days?: number } = {},
): Promise<string[]> {
  const remote = options.remote ?? "origin";
  const stale = (await listRefs(repo, remote))
    .filter((r) => expired(r, now, options.days))
    .map((r) => r.ref);
  if (stale.length > 0) {
    await $`git push --quiet ${remote} --delete ${stale}`.cwd(repo);
  }
  return stale;
}

/** The paths in a published ref, throwing unless each is a regular file in its suite's `results/`. */
async function resultPaths(repo: string, ref: string, slug: string): Promise<string[]> {
  const entries = (await $`git ls-tree -r -z ${ref}`.cwd(repo).text()).split("\0").filter(Boolean);
  return entries.map((entry) => {
    const path = entry.slice(entry.indexOf("\t") + 1);
    const suite = path.slice(0, Math.max(0, path.indexOf("/results/")));
    if (
      !entry.startsWith("100") ||
      !SUITE_GLOBS.some((glob) => new Glob(glob).match(suite)) ||
      suiteSlug(suite) !== slug ||
      path.split("/").some((part) => [".", "..", ".git"].includes(part.toLowerCase()))
    ) {
      throw new Error(`${ref} holds ${JSON.stringify(path)}, not a file in its suite's results`);
    }
    return path;
  });
}

/**
 * Fetches every published ref for the given runs and extracts each at its repo path under
 * `root`, so a run's results land in `<suite>/results/<run>/` where `compare.ts` and `calls.ts`
 * read them. Keeps the fetched refs locally under the same names. Returns the extracted
 * `aggregate-result.json` paths by run id, empty for a run with nothing published. Throws before
 * extracting anything when a ref has a path outside its suite's results.
 */
export async function fetchRuns(
  root: string,
  runIds: string[],
  options: { remote?: string } = {},
): Promise<Map<string, string[]>> {
  const wanted = new Set(runIds);
  const refs = (await listRefs(root, options.remote)).filter((r) => wanted.has(r.runId));
  if (refs.length > 0) {
    const specs = refs.map((r) => `+${r.ref}:${r.ref}`);
    await $`git fetch --quiet --no-tags ${options.remote ?? "origin"} ${specs}`.cwd(root);
  }
  const checked = await Promise.all(
    refs.map(async (r) => ({ ...r, paths: await resultPaths(root, r.ref, r.slug) })),
  );
  const extracted = await Promise.all(
    checked.map(async ({ ref, runId, paths }) => {
      const files = paths.filter((f) => f.endsWith(`/${RESULT_FILE}`)).map((f) => join(root, f));
      await $`git archive --format=tar ${ref} | tar -xf - -C ${root}`.cwd(root);
      return { runId, files };
    }),
  );
  return new Map(
    runIds.map((id) => [
      id,
      extracted
        .filter((e) => e.runId === id)
        .flatMap((e) => e.files)
        .toSorted(),
    ]),
  );
}

/** The `eval-*` artifacts already extracted under `dir`, one subdirectory each. */
export function extractedArtifacts(dir: string, runId: string): Artifact[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const slug = entry.isDirectory() ? artifactSlug(entry.name, runId) : undefined;
    return slug === undefined ? [] : [{ slug, dir: join(dir, entry.name) }];
  });
}
