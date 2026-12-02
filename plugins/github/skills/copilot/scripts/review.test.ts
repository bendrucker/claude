import { describe, expect, test } from "bun:test";
import {
  AGENTIC_TOOL_ARGS,
  ALL_CLASSES,
  type Angle,
  ANGLES,
  buildPrompt,
  copilotArgs,
  copilotAuth,
  type Diff,
  daysUntilReset,
  deriveUsage,
  exceedsEntitlement,
  type Meter,
  resolveTier,
  runCopilot,
  runWithFallback,
  type Snapshot,
  type Spawn,
  splitPaths,
  type Tier,
} from "./review";

describe("splitPaths", () => {
  // git only emits these intact with -z. Newline splitting turns each into a path that
  // does not exist, and the file silently drops out of the review.
  test.each([
    ["plain", "a.ts\0b.ts\0", ["a.ts", "b.ts"]],
    ["non-ascii", "café.ts\0", ["café.ts"]],
    ["newline in name", "we\nird.ts\0ok.ts\0", ["we\nird.ts", "ok.ts"]],
    ["no trailing separator", "only.ts", ["only.ts"]],
    ["empty", "", []],
  ])("%s", (_name, output, expected) => {
    expect(splitPaths(output)).toEqual(expected);
  });
});

describe("buildPrompt", () => {
  const diff: Diff = { base: "origin/main", patch: "@@ -1 +1 @@\n-old\n+new", files: ["a.ts"] };

  test("carries the diff, the focus, and the file body", () => {
    const prompt = buildPrompt(diff, new Map([["a.ts", "export const x = 1;"]]), [], "FOCUS HERE");

    expect(prompt).toContain("FOCUS HERE");
    expect(prompt).toContain("## Diff (against origin/main)");
    expect(prompt).toContain("+new");
    expect(prompt).toContain("### a.ts");
    expect(prompt).toContain("export const x = 1;");
    expect(prompt).toContain("Do NOT summarize the change");
  });

  test("names omitted files so the model knows its view is partial", () => {
    const prompt = buildPrompt(diff, new Map(), ["huge.ts"], "FOCUS");

    expect(prompt).toContain("Not included in full because of size: huge.ts");
    expect(prompt).not.toContain("## Full contents");
  });

  // The one-shot rules forbid reading files, which is correct when the prompt is everything
  // the model gets and actively wrong when it is sitting in a checkout.
  test("tells an agentic run to read the repository instead of forbidding it", () => {
    const prompt = buildPrompt(diff, new Map(), [], "FOCUS", true);

    expect(prompt).toContain("disposable checkout");
    expect(prompt).not.toContain("You have no filesystem or network access");
    expect(prompt).toContain("Do NOT edit, create, or delete any file");
  });
});

describe("budget", () => {
  test.each<[string, number, Tier]>([
    ["drained", 10, "constrained"],
    ["at the constrained edge", 24.9, "constrained"],
    ["nominal daily allowance", 48.4, "normal"],
    ["at the abundant edge", 60, "normal"],
    ["spending down a surplus", 75, "abundant"],
  ])("%s pace reads %p as %s", (_name, pace, tier) => {
    expect(resolveTier(pace)).toBe(tier);
  });

  test.each([
    ["mid-cycle", "2026-09-01", "2026-08-18T03:53:00Z", 14],
    ["partial day rounds up", "2026-09-01", "2026-08-31T23:00:00Z", 1],
    // Without the floor, reset day divides by zero and every pace reads abundant.
    ["reset day floors at one", "2026-09-01", "2026-09-01T12:00:00Z", 1],
    ["past the reset floors at one", "2026-09-01", "2026-09-03T00:00:00Z", 1],
  ])("%s", (_name, resetDate, now, expected) => {
    expect(daysUntilReset(resetDate, new Date(now))).toBe(expected);
  });

  test("refuses an unparseable reset date rather than guessing a pace", () => {
    expect(() => daysUntilReset("", new Date())).toThrow("Unparseable");
  });

  // Each of these derives the other. Defaulting an absent credits_used to 0 would read an
  // account with 10 credits left as untouched, and the guard would clear every shape.
  test.each<[string, Snapshot, number, number]>([
    ["both reported", { entitlement: 1500, credits_used: 447, remaining: 1052 }, 447, 1052],
    ["only credits_used", { entitlement: 1500, credits_used: 1490 }, 1490, 10],
    ["only remaining", { entitlement: 1500, remaining: 10 }, 1490, 10],
  ])("%s", (_name, snapshot, used, remaining) => {
    expect(deriveUsage(snapshot, 1500)).toEqual({ used, remaining });
  });

  test("refuses a quota that reports neither figure", () => {
    expect(() => deriveUsage({ entitlement: 1500 }, 1500)).toThrow("neither");
  });

  // Derived from the same functions the script uses, so a fixture cannot claim a tier its own
  // pace contradicts.
  const meter = (used: number): Meter => {
    const remaining = 1500 - used;
    const days = 14;
    const pace = remaining / days;
    return {
      used,
      remaining,
      entitlement: 1500,
      resetDate: "2026-09-01",
      days,
      pace,
      tier: resolveTier(pace),
    };
  };

  // The reserve is the whole session cap plus one soft-cap overshoot per session, so the wall
  // arrives well before the entitlement does. That gap is the stranding the guard trades for
  // safety, and it widens with the angle count because each spawn can overrun on its own.
  test.each<[string, number, number, number, boolean]>([
    ["a fresh month clears every shape", 0, 90, 3, false],
    ["3 angles fit at exactly the boundary", 1335, 90, 3, false],
    ["3 angles refuse one credit past it", 1336, 90, 3, true],
    // One overshoot reserve for three spawns would have cleared this, then billed overage.
    ["3 angles refuse where a single reserve would have passed", 1385, 90, 3, true],
    ["agentic fits at exactly the boundary", 1415, 60, 1, false],
    ["agentic refuses one credit past it", 1416, 60, 1, true],
    ["a degraded single angle still fits", 1400, 30, 1, false],
  ])("%s", (_name, used, plannedCap, sessions, expected) => {
    expect(exceedsEntitlement(meter(used), plannedCap, sessions)).toBe(expected);
  });
});

describe("angles", () => {
  test("stay disjoint so extra calls buy coverage rather than agreement", () => {
    expect(ANGLES).toHaveLength(3);
    expect(new Set(ANGLES.map((angle) => angle.id)).size).toBe(3);
    for (const angle of ANGLES) {
      expect(angle.focus).toContain("Look ONLY for these two classes");
    }
  });

  // The default is one angle, so a second hand-written copy of the class list would send the
  // weaker text on almost every run. Both shapes read the same definitions.
  test("cover the same defect classes as the single-angle prompt", () => {
    const split = ANGLES.map((angle) => angle.focus).join("\n");
    for (const sentence of ALL_CLASSES.split("\n").filter((line) => /^\d+\. /.test(line))) {
      expect(split).toContain(sentence.replace(/^\d+\. /, ""));
    }
  });
});

describe("copilotArgs", () => {
  const args = (agentic: boolean) =>
    copilotArgs({ model: "gpt-6.1-terra", cap: 30, cwd: ".", agentic, env: {} });

  // The cap is the only per-session ceiling, and the preflight guard reserves exactly this
  // number before the spawn. A shape that omits it can bill past what was reserved.
  test.each([
    ["one-shot", false],
    ["agentic", true],
  ])("%s carries the credit cap", (_name, agentic) => {
    const argv = args(agentic);
    expect(argv[argv.indexOf("--max-ai-credits") + 1]).toBe("30");
  });

  test("one-shot enables no tools", () => {
    expect(args(false)).not.toContain("--allow-all-tools");
    expect(args(false)).not.toContain("--deny-tool");
  });

  // Deny beats --allow-all-tools, so this list is the whole containment boundary. A dropped
  // or misspelled entry opens a path the sandbox does not close.
  test("agentic denies every tool the containment argument depends on", () => {
    const argv = args(true);
    expect(argv).toContain("--allow-all-tools");
    const denied = AGENTIC_TOOL_ARGS.filter(
      (_arg, index) => AGENTIC_TOOL_ARGS[index - 1] === "--deny-tool",
    );
    expect(denied).toEqual([
      "write",
      "url",
      "shell(git push)",
      "shell(gh:*)",
      "shell(curl:*)",
      "shell(wget:*)",
    ]);
    for (const tool of denied) {
      expect(argv[argv.indexOf(tool) - 1]).toBe("--deny-tool");
    }
  });

  // -p is what puts the prompt in argv. Omitting it is what makes Copilot read stdin, so its
  // presence would silently put the prompt back under ARG_MAX.
  test.each([
    ["one-shot", false],
    ["agentic", true],
  ])("%s passes no -p, so Copilot reads the prompt from stdin", (_name, agentic) => {
    expect(args(agentic)).not.toContain("-p");
    expect(args(agentic)).not.toContain("--prompt");
  });
});

describe("runCopilot", () => {
  const angle: Angle = { id: "all", title: "All defect classes", focus: "FOCUS" };
  const options = {
    model: "gpt-6.1-terra",
    cap: 30,
    cwd: "/",
    agentic: false,
    env: { COPILOT_GITHUB_TOKEN: "gho_resolved" },
  };

  const record = (output: string, exitCode = 0) => {
    const seen: { args: string[]; stdin: string; env: Record<string, string> } = {
      args: [],
      stdin: "",
      env: {},
    };
    const spawn: Spawn = (args, stdin, _cwd, env) => {
      seen.args = args;
      seen.stdin = new TextDecoder().decode(stdin);
      seen.env = env;
      return {
        stdout: new Blob([output]).stream(),
        stderr: new Blob([]).stream(),
        exited: Promise.resolve(exitCode),
      };
    };
    return { seen, spawn };
  };

  // A stacked review assembles hundreds of KB. Every byte has to arrive on stdin, which has
  // no size limit, and none of it in argv, which does.
  test("hands a prompt far past ARG_MAX to stdin intact", async () => {
    const prompt = `HEAD ${"lorem ipsum ".repeat(42_000)}TAIL`;
    expect(Buffer.byteLength(prompt, "utf8")).toBeGreaterThan(500_000);
    const { seen, spawn } = record("no defects");

    await runCopilot(prompt, angle, options, spawn);

    expect(seen.stdin).toBe(prompt);
    expect(seen.args.some((arg) => arg.includes("HEAD") || arg.includes("TAIL"))).toBe(false);
  });

  // The spend this reports is what lands in the transcript, and a footer it cannot parse
  // reports a review as free.
  test.each<[string, string, number | null]>([
    ["a billed run", "findings\n\nAI Credits    7.58\nDuration   35s", 7.58],
    ["a run that reported none", "findings\n\nDuration   35s", null],
  ])("reads the credits off %s", async (_name, output, credits) => {
    const { spawn } = record(output);

    expect((await runCopilot("p", angle, options, spawn)).credits).toBe(credits);
  });

  test("hands the resolved token to the spawn", async () => {
    const { seen, spawn } = record("no defects");

    await runCopilot("p", angle, options, spawn);

    expect(seen.env).toEqual({ COPILOT_GITHUB_TOKEN: "gho_resolved" });
  });

  test("carries the child's failure back so a broken run is not read as a clean review", async () => {
    const { spawn } = record("boom", 1);

    expect((await runCopilot("p", angle, options, spawn)).exitCode).toBe(1);
  });
});

describe("runWithFallback", () => {
  const angle: Angle = { id: "all", title: "All defect classes", focus: "FOCUS" };
  const options = { cap: 30, cwd: "/", agentic: false, env: {} };
  const rejected = (model: string) =>
    `Execution failed: Model "${model}" is not available.\n\nAI Credits 0 (1s)`;

  const replay = (outputs: Record<string, [string, number]>) => {
    const models: string[] = [];
    const spawn: Spawn = (args) => {
      const model = args[args.indexOf("--model") + 1] ?? "";
      models.push(model);
      const [output, exitCode] = outputs[model] ?? ["unexpected model", 1];
      return {
        stdout: new Blob([output]).stream(),
        stderr: new Blob([]).stream(),
        exited: Promise.resolve(exitCode),
      };
    };
    return { models, spawn };
  };

  test.each<{
    name: string;
    outputs: Record<string, [string, number]>;
    tried: string[];
    model: string;
  }>([
    {
      name: "retries once on the next model when the first is rejected for free",
      outputs: {
        "gpt-6.2-terra": [rejected("gpt-6.2-terra"), 1],
        "gpt-6.1-terra": ["NO DEFECTS FOUND\nAI Credits 7.4", 0],
      },
      tried: ["gpt-6.2-terra", "gpt-6.1-terra"],
      model: "gpt-6.1-terra",
    },
    {
      name: "keeps a billed failure rather than paying again",
      outputs: { "gpt-6.2-terra": ['Model "x" is not available\nAI Credits 3.1', 1] },
      tried: ["gpt-6.2-terra"],
      model: "gpt-6.2-terra",
    },
    {
      name: "keeps a rejection with no credit footer, which could have been billed",
      outputs: {
        "gpt-6.2-terra": [`Execution failed: Model "gpt-6.2-terra" is not available.`, 1],
      },
      tried: ["gpt-6.2-terra"],
      model: "gpt-6.2-terra",
    },
    {
      name: "keeps an unrelated failure",
      outputs: { "gpt-6.2-terra": ["network down", 1] },
      tried: ["gpt-6.2-terra"],
      model: "gpt-6.2-terra",
    },
  ])("$name", async ({ outputs, tried, model }) => {
    const { models, spawn } = replay(outputs);

    const result = await runWithFallback(
      "p",
      angle,
      ["gpt-6.2-terra", "gpt-6.1-terra"],
      options,
      spawn,
    );

    expect(models).toEqual(tried);
    expect(result.model).toBe(model);
  });

  test("reports the last rejection when every candidate is unavailable", async () => {
    const { spawn } = replay({ "gpt-6.1-terra": [rejected("gpt-6.1-terra"), 1] });

    const result = await runWithFallback("p", angle, ["gpt-6.1-terra"], options, spawn);

    expect(result.exitCode).toBe(1);
  });
});

describe("copilotAuth", () => {
  test.each(["COPILOT_GITHUB_TOKEN", "GH_TOKEN", "GITHUB_TOKEN"])(
    "defers to %s without asking gh",
    (name) => {
      const ghToken = () => {
        throw new Error("gh should not run");
      };
      expect(copilotAuth({ [name]: "set" }, ghToken)).toEqual({});
    },
  );

  test("resolves a token from gh when the environment has none", () => {
    expect(copilotAuth({ GH_TOKEN: "" }, () => "gho_gh")).toEqual({
      COPILOT_GITHUB_TOKEN: "gho_gh",
    });
  });

  test("returns null when gh has no token either", () => {
    expect(copilotAuth({}, () => null)).toBeNull();
  });
});
