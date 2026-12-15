#!/usr/bin/env bun
// Counts unrequested edits per run: each failed keep-* grader is a line or sentence of the
// user's draft that the session changed without being asked.
import { Command } from "@commander-js/extra-typings";
import { eachRun, readResult } from "../../../../../packages/evals/result";

const program = new Command("unrequested")
  .description("Unrequested edits per run for each column of pooled aggregate-result.json paths")
  .argument("<columns...>", "comma-joined aggregate-result.json paths, one column each")
  .option("--arm <arm>", "arm to read", "with")
  .option("--skip-case <name...>", "cases to leave out of every column")
  .action(async (columns, options) => {
    const read = await Promise.all(
      columns.map((column) => Promise.all(column.split(",").map((path) => readResult(path)))),
    );
    for (const [i, results] of read.entries()) {
      const column = columns[i];
      let runs = 0;
      let edits = 0;
      let touched = 0;
      for (const result of results) {
        for (const { case: name, arm, run } of eachRun(result)) {
          if (arm !== options.arm || (options.skipCase ?? []).includes(name)) {
            continue;
          }
          const failed = run.graders.filter((g) => g.name.startsWith("keep-") && !g.passed).length;
          runs += 1;
          edits += failed;
          touched += failed > 0 ? 1 : 0;
        }
      }
      const rate = runs === 0 ? 0 : edits / runs;
      console.log(`${rate.toFixed(3)} per run  ${edits} edits  ${touched}/${runs} runs  ${column}`);
    }
  });

await program.parseAsync();
