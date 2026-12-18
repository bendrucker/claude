#!/usr/bin/env bun
import { Command } from "@commander-js/extra-typings";
import { explain } from "../../packages/evals/explain";
import { resultPath } from "../../packages/evals/layout";

function verdict(passed: boolean): string {
  return passed ? "PASS" : "FAIL";
}

export const program = new Command("explain.ts")
  .description(
    "Explain llm grader verdicts in a stored run. The runner records each verdict's judge votes and the text it judged but not the judge's reasoning, so this re-judges that text with the suite's judge model and prints the verdict and reason beside the recorded votes. Each re-judge is one model call: filter to the verdicts in question.",
  )
  .argument("<results>", "a native results directory")
  .option("--case <glob>", "only cases matching this glob")
  .option("--grader <name>", "only this grader")
  .option("--arm <arm>", "only this arm, such as with")
  .option("--failed", "only verdicts that failed")
  .option("--model <model>", "judge model, in place of the suite's judge_model")
  .option("--json", "print the explanations as JSON")
  .action(async (results, options) => {
    const explained = await explain(resultPath(results), options);
    if (options.json === true) {
      console.log(JSON.stringify(explained, null, 2));
      return;
    }
    for (const e of explained) {
      const votes = e.votes.map(verdict).join(" ");
      const agrees = e.rejudged.passed === e.passed ? "" : " (disagrees with the recorded verdict)";
      console.log(
        `${e.case}/${e.arm}/${e.n} ${e.grader}: recorded ${votes}, re-judged ${verdict(e.rejudged.passed)}${agrees}\n  ${e.rejudged.reason}`,
      );
    }
    if (explained.length === 0) {
      console.log("No llm verdicts match.");
    }
  });

if (import.meta.main) {
  await program.parseAsync();
}
