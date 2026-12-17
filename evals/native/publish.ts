#!/usr/bin/env bun
import { mkdtempSync } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Command } from "@commander-js/extra-typings";
import { $ } from "bun";
import { z } from "zod";
import {
  artifactSlug,
  extractedArtifacts,
  prune,
  publish,
  SECRET_ENV,
} from "../../packages/evals/published";
import type { Published } from "../../packages/evals/published";

const RunInfo = z.object({ created_at: z.string(), html_url: z.string() });
const Artifacts = z.object({
  artifacts: z.array(z.object({ id: z.number(), name: z.string(), expired: z.boolean() })),
});

/** Downloads a run's eval result artifacts and publishes them, returning what was pushed. */
async function publishRun(
  root: string,
  repo: string,
  runId: string,
  options: { remote: string; secrets: string[] },
): Promise<Published[]> {
  const api = `repos/${repo}/actions/runs/${runId}`;
  const [run, listing] = await Promise.all([
    $`gh api ${api}`.json().then((json: unknown) => RunInfo.parse(json)),
    $`gh api ${`${api}/artifacts?per_page=100`}`
      .json()
      .then((json: unknown) => Artifacts.parse(json)),
  ]);
  const listed = listing.artifacts.filter(
    (a) => !a.expired && artifactSlug(a.name, runId) !== undefined,
  );
  const dir = mkdtempSync(join(tmpdir(), `eval-artifacts-${runId}-`));
  try {
    await Promise.all(
      listed.map(async (artifact) => {
        const zip = join(dir, `${artifact.name}.zip`);
        await $`gh api ${`repos/${repo}/actions/artifacts/${artifact.id}/zip`} > ${zip}`;
        await mkdir(join(dir, artifact.name));
        await $`unzip -q ${zip} -d ${join(dir, artifact.name)}`;
      }),
    );
    return await publish(
      root,
      { runId, date: run.created_at.slice(0, 10), url: run.html_url },
      extractedArtifacts(dir, runId),
      options,
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export const program = new Command("publish.ts")
  .description(
    "Publish eval.yml runs' result artifacts as git refs under refs/eval-results/, which cloud sessions can fetch where artifact downloads are blocked, then delete refs past the retention window. fetch.ts reads them back.",
  )
  .argument("<run-ids...>", "Actions run ids of eval.yml")
  .option("--repo <owner/name>", "repository the runs belong to, by default $GITHUB_REPOSITORY")
  .option("--remote <name>", "git remote to push to", "origin")
  .action(async (runIds, options) => {
    const repo =
      options.repo ??
      process.env.GITHUB_REPOSITORY ??
      program.error("--repo or GITHUB_REPOSITORY is required");
    const root = (await $`git rev-parse --show-toplevel`.text()).trim();
    const secrets = SECRET_ENV.flatMap((name) => process.env[name] ?? []);
    const published = await Promise.all(
      runIds.map(async (runId) =>
        publishRun(root, repo, runId, { remote: options.remote, secrets }),
      ),
    );
    for (const [i, runId] of runIds.entries()) {
      const pushed = published[i] ?? [];
      if (pushed.length === 0) {
        console.log(`run ${runId}: no eval result artifacts`);
      }
      for (const p of pushed) {
        console.log(`run ${runId}: ${p.suite} -> ${p.ref}`);
      }
    }
    for (const ref of await prune(root, new Date(), { remote: options.remote })) {
      console.log(`pruned ${ref}`);
    }
  });

if (import.meta.main) {
  await program.parseAsync();
}
