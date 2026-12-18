import { dirname, join, resolve } from "node:path";
import { z } from "zod";
import { structured } from "../eval-judge/call";
import type { QueryFn } from "../eval-judge/call";
import { frontmatter } from "./graders";
import { mapPool } from "./pool";
import { readResult } from "./result";
import { readSuite } from "./suite";

/** An llm grader verdict as the runner records it: votes and the judged text, but no reasoning. */
export interface Judged {
  case: string;
  arm: string;
  n: number;
  grader: string;
  passed: boolean;
  votes: boolean[];
  evidence: string;
}

const Recorded = z.looseObject({
  name: z.string(),
  passed: z.boolean(),
  judgeVotes: z.array(z.boolean()).optional(),
  evidence: z.string().optional(),
});

export interface Filter {
  case?: string | undefined;
  grader?: string | undefined;
  arm?: string | undefined;
  failed?: boolean | undefined;
}

/** The llm grader verdicts in a stored result that match the filter. */
export async function judged(resultFile: string, filter: Filter = {}): Promise<Judged[]> {
  const result = await readResult(resultFile);
  const glob = new Bun.Glob(filter.case ?? "*");
  return result.cases
    .filter((c) => glob.match(c.name))
    .flatMap((c) =>
      Object.entries(c.arms)
        .filter(([arm]) => filter.arm === undefined || filter.arm === arm)
        .flatMap(([arm, runs]) =>
          runs.flatMap((run, n) =>
            run.graders.flatMap((raw) => {
              const g = Recorded.parse(raw);
              const keep =
                g.judgeVotes !== undefined &&
                g.evidence !== undefined &&
                (filter.grader === undefined || filter.grader === g.name) &&
                (filter.failed !== true || !g.passed);
              return keep
                ? [
                    {
                      case: c.name,
                      arm,
                      n,
                      grader: g.name,
                      passed: g.passed,
                      votes: g.judgeVotes ?? [],
                      evidence: g.evidence ?? "",
                    },
                  ]
                : [];
            }),
          ),
        ),
    );
}

/** A grader's criterion: its markdown body, from the case or the suite's shared graders. */
export async function criterion(suite: string, name: string, grader: string): Promise<string> {
  const files = [
    join(suite, name, "graders", `${grader}.md`),
    join(suite, "graders", `${grader}.md`),
  ];
  const found = await Promise.all(files.map(async (f) => ((await Bun.file(f).exists()) ? f : "")));
  const file = found.find((f) => f !== "");
  if (file === undefined) {
    throw new Error(`no grader file for ${name}/${grader} in ${suite}`);
  }
  const [, body] = frontmatter(await Bun.file(file).text());
  return body.trim();
}

export const Explanation = z.object({
  passed: z.boolean(),
  reason: z.string().describe("One or two sentences, quoting the passage that decides the verdict"),
});
export type Explanation = z.output<typeof Explanation>;

export function prompt(rubric: string, evidence: string): string {
  return [
    "You grade one eval run against one criterion. Decide pass or fail, then give the reason, quoting the passage of the text that decides it, or saying what is missing.",
    `<criterion>\n${rubric}\n</criterion>`,
    `<text>\n${evidence}\n</text>`,
  ].join("\n\n");
}

export interface Explained extends Judged {
  rejudged: Explanation;
}

export interface ExplainOptions extends Filter {
  /** Overrides the suite's judge_model. */
  model?: string | undefined;
  concurrency?: number;
  query?: QueryFn;
}

/**
 * Re-judges each recorded llm verdict in a stored run with the suite's judge model and asks for
 * the reason, since the runner keeps only the votes. The re-judge is a fresh call, so it explains
 * the recorded verdict only where the two agree.
 */
export async function explain(
  resultFile: string,
  options: ExplainOptions = {},
): Promise<Explained[]> {
  const suite = dirname(dirname(dirname(resolve(resultFile))));
  const model = options.model ?? (await readSuite(suite)).judge_model;
  const items = await judged(resultFile, options);
  return mapPool(items, options.concurrency ?? 4, async (item) => {
    const rubric = await criterion(suite, item.case, item.grader);
    const rejudged = await structured(Explanation, prompt(rubric, item.evidence), {
      model,
      label: `${item.case}/${item.arm}/${item.n} ${item.grader} re-judge`,
      ...(options.query === undefined ? null : { query: options.query }),
    });
    return { ...item, rejudged };
  });
}
