import { describe, expect, test } from "bun:test";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Message, QueryFn } from "../eval-judge/call";
import { explain, judged, prompt } from "./explain";

const llm = (name: string, passed: boolean) => ({
  name,
  passed,
  explanation: `judge votes: ${passed ? "PASS" : "FAIL"}`,
  judgeVotes: [passed],
  evidence: `body for ${name}`,
});

async function fixture(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "explain-"));
  const suite = join(root, "plugins", "p", "evals", "s");
  await Bun.write(join(suite, "suite.yaml"), "judge_model: judge-x\n");
  await Bun.write(
    join(suite, "one", "graders", "decision.md"),
    "---\ntype: llm\n---\nPass when it says why.\n",
  );
  await Bun.write(join(suite, "graders", "shared.md"), "---\ntype: llm\n---\nShared criterion.\n");
  const results = join(suite, "results", "r1");
  await Bun.write(
    join(results, "aggregate-result.json"),
    JSON.stringify({
      cases: [
        {
          name: "one",
          arms: {
            with: [
              {
                score: 0.5,
                graders: [
                  llm("decision", false),
                  llm("shared", true),
                  { name: "re", passed: true, explanation: "matched" },
                ],
              },
            ],
            without: [{ score: 1, graders: [llm("decision", true)] }],
          },
        },
      ],
    }),
  );
  return join(results, "aggregate-result.json");
}

describe("judged", () => {
  test("lists llm verdicts only, filtered", async () => {
    const file = await fixture();
    expect((await judged(file)).map((j) => `${j.arm}/${j.grader}`)).toEqual([
      "with/decision",
      "with/shared",
      "without/decision",
    ]);
    expect((await judged(file, { failed: true })).map((j) => `${j.arm}/${j.grader}`)).toEqual([
      "with/decision",
    ]);
    expect(await judged(file, { case: "two*" })).toEqual([]);
  });
});

describe("explain", () => {
  test("re-judges with the suite judge model and the grader body", async () => {
    const file = await fixture();
    const calls: { model: string | undefined; prompt: string }[] = [];
    const message: Message = {
      type: "result",
      subtype: "success",
      structured_output: { passed: false, reason: "no reason given" },
    };
    const query: QueryFn = ({ prompt: p, options }) => {
      calls.push({ model: options.model, prompt: p });
      const it = [message][Symbol.iterator]();
      return { [Symbol.asyncIterator]: () => ({ next: () => Promise.resolve(it.next()) }) };
    };
    const out = await explain(file, { grader: "decision", arm: "with", query });
    expect(out).toHaveLength(1);
    expect(out[0]?.rejudged).toEqual({ passed: false, reason: "no reason given" });
    expect(calls).toEqual([
      { model: "judge-x", prompt: prompt("Pass when it says why.", "body for decision") },
    ]);
    const shared = await explain(file, { grader: "shared", query });
    expect(calls.at(-1)?.prompt).toContain("Shared criterion.");
    expect(shared).toHaveLength(1);
  });
});
