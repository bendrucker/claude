#!/usr/bin/env bun
import { Command } from "@commander-js/extra-typings";
import { $ } from "bun";
import { fetchRuns, listRefs } from "../../packages/evals/published";

export const program = new Command("fetch.ts")
  .description(
    "Fetch eval.yml runs' published results into each suite's results/ directory, with aggregate-result.json and every trace, for compare.ts, calls.ts, and regrade.ts. Works where Actions artifact downloads are blocked, as in cloud sessions. With no run ids, lists the published runs, newest first.",
  )
  .argument("[run-ids...]", "Actions run ids of eval.yml, from gh run list --workflow eval.yml")
  .option("--remote <name>", "git remote to fetch from", "origin")
  .action(async (runIds, options) => {
    const root = (await $`git rev-parse --show-toplevel`.text()).trim();
    if (runIds.length === 0) {
      const refs = (await listRefs(root, options.remote)).toSorted((a, b) =>
        a.date === b.date ? b.runId.localeCompare(a.runId) : b.date.localeCompare(a.date),
      );
      for (const r of refs) {
        console.log(`${r.date}\t${r.runId}\t${r.slug}`);
      }
      return;
    }
    const fetched = await fetchRuns(root, runIds, { remote: options.remote });
    for (const [runId, paths] of fetched) {
      if (paths.length === 0) {
        process.exitCode = 1;
        console.error(
          `run ${runId}: nothing published. gh workflow run eval.yml -f republish=${runId} publishes a run from before publishing existed, while its artifact lasts.`,
        );
      }
      for (const path of paths) {
        console.log(path);
      }
    }
  });

if (import.meta.main) {
  await program.parseAsync();
}
