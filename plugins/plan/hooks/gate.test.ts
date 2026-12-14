import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtempSync, readdirSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type {
  PreToolUseHookInput,
  PreToolUseHookSpecificOutput,
} from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { LIMIT } from "../mod/register";
import recorded from "./fixtures/re-presents.json";
import {
  APPEND_ONLY_REASON,
  DENY_REASON,
  processInput,
  SIZE_THRESHOLD,
  sizeReason,
  StateUnavailableError,
} from "./gate";

const GateOutput = z.object({
  hookSpecificOutput: z.looseObject({
    permissionDecision: z.string(),
    permissionDecisionReason: z.string().optional(),
  }),
});

let stateRoot: string;

beforeEach(() => {
  stateRoot = mkdtempSync(join(tmpdir(), "plan-gate-"));
});

afterEach(async () => {
  await rm(stateRoot, { recursive: true, force: true });
});

function mockInput(plan: string, sessionId = "session-1"): PreToolUseHookInput {
  return {
    hook_event_name: "PreToolUse",
    session_id: sessionId,
    transcript_path: "/tmp/test",
    cwd: "/tmp",
    tool_name: "ExitPlanMode",
    tool_input: { plan },
    tool_use_id: "test",
  };
}

async function decision(
  plan: string,
  sessionId = "session-1",
): Promise<PreToolUseHookSpecificOutput | null> {
  const result = await processInput(mockInput(plan, sessionId), stateRoot);
  const specific = result?.hookSpecificOutput;
  return specific?.hookEventName === "PreToolUse" ? specific : null;
}

/** Asserts the gate denied, and hands back the reason for the caller to match on. */
function denialReason(result: PreToolUseHookSpecificOutput | null): string {
  expect(result?.permissionDecision).toBe("deny");
  return result?.permissionDecisionReason ?? "";
}
interface GateRun {
  stdout: string;
  stderr: string;
  exitCode: number;
}

async function runGate(input: PreToolUseHookInput): Promise<GateRun> {
  const gate = Bun.spawn(["bun", join(import.meta.dir, "gate.ts")], {
    stdin: new TextEncoder().encode(JSON.stringify(input)),
    stdout: "pipe",
    stderr: "pipe",
    env: { ...process.env, CLAUDE_PLAN_MARKER_ROOT: stateRoot },
  });

  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(gate.stdout).text(),
    new Response(gate.stderr).text(),
    gate.exited,
  ]);
  return { stdout, stderr, exitCode };
}

describe("first presentation", () => {
  it("allows silently with no prior state", async () => {
    expect(await decision("My plan")).toBeNull();
  });

  it("records the hash for the next call", async () => {
    await decision("My plan");
    expect(readdirSync(join(stateRoot, "session-1"))).toContain("exit-plan-hash");
  });
});

describe("unchanged re-present", () => {
  const body = (prefix: string) =>
    Array.from({ length: 20 }, (_, i) => `${prefix} line ${i}`).join("\n");
  const plan = body("alpha");
  const rewritten = body("bravo");

  it("denies an unchanged resubmission", async () => {
    await decision(plan);
    expect(denialReason(await decision(plan))).toBe(DENY_REASON);
  });

  it("denies repeatedly until the text changes", async () => {
    await decision(plan);
    expect((await decision(plan))?.permissionDecision).toBe("deny");
    expect((await decision(plan))?.permissionDecision).toBe("deny");
    expect(await decision(rewritten)).toBeNull();
  });

  it.each<{ name: string; changedPlan: string }>([
    { name: "allows a changed plan", changedPlan: rewritten },
    { name: "treats trailing-whitespace-only changes as changed", changedPlan: `${plan} \n` },
  ])("$name", async ({ changedPlan }) => {
    await decision(plan);
    expect(await decision(changedPlan)).toBeNull();
  });

  it("updates the stored hash on allow, so re-presenting the new text denies", async () => {
    await decision("Plan A");
    await decision("Plan B");
    expect((await decision("Plan B"))?.permissionDecision).toBe("deny");
  });

  it("keeps sessions independent", async () => {
    await decision("My plan", "session-1");
    expect(await decision("My plan", "session-2")).toBeNull();
  });
});

describe("append-only re-present", () => {
  const lines = (count: number, prefix = "line") =>
    Array.from({ length: count }, (_, i) => `${prefix} ${i}`);
  const initial = lines(10).join("\n");

  /** Presents `plan` twice, so the gate's unchanged rule denies the second. */
  async function denied(plan: string): Promise<void> {
    await decision(plan);
    expect((await decision(plan))?.permissionDecisionReason).toBe(DENY_REASON);
  }

  it("denies a denied plan patched with new lines", async () => {
    await denied(initial);
    expect(denialReason(await decision(`${initial}\nline 10`))).toBe(APPEND_ONLY_REASON);
  });

  it("allows an additive revision of a plan that reached the user", async () => {
    await decision(initial);
    expect(await decision(`${initial}\nline 10\nline 11`)).toBeNull();
  });

  it("denies a line swap that carries a denied plan at zero net growth", async () => {
    const base = lines(50).join("\n");
    await denied(base);
    // Trade 3 lines for 3 new ones: carry-over 0.94, no net size change.
    const swapped = [...lines(47), ...lines(3, "swapped")].join("\n");
    expect(denialReason(await decision(swapped))).toBe(APPEND_ONLY_REASON);
  });

  it("allows a genuine revision with low carry-over", async () => {
    await denied(initial);
    expect(await decision(lines(10, "note").join("\n"))).toBeNull();
  });

  it("allows a re-present that adds no new lines", async () => {
    await denied(initial);
    // Same lines, reordered: full carry-over, nothing introduced.
    expect(await decision(lines(10).toReversed().join("\n"))).toBeNull();
  });

  it("allows a re-present that removes more than the incidental-drop allowance", async () => {
    const big = lines(100).join("\n");
    await denied(big);
    // Drop 4 prior lines and add 5 new ones: carry-over is still >= 0.9, but
    // removal exceeds the incidental-drop allowance, so this is a real edit.
    expect(await decision([...lines(96), ...lines(5, "new")].join("\n"))).toBeNull();
  });

  it("allows when the stored line set is corrupt", async () => {
    await denied(initial);
    await Bun.write(join(stateRoot, "session-1", "exit-plan-lines"), "not json");
    expect(await decision(`${initial}\nline 10`)).toBeNull();
  });

  it("gives the unchanged-plan reason when the append-only re-present repeats", async () => {
    await denied(initial);
    await decision(`${initial}\nline 10`);
    expect((await decision(`${initial}\nline 10`))?.permissionDecisionReason).toBe(DENY_REASON);
  });

  it("denies once for append-only, not size, when the re-present is also oversized", async () => {
    const pad = "x".repeat(120);
    const padded = (count: number, prefix: string) =>
      Array.from({ length: count }, (_, i) => `${prefix} ${i} ${pad}`);
    const base = padded(72, "line").join("\n");
    expect(base.length).toBeLessThan(10_000);
    await denied(base);

    const grown = [...padded(72, "line"), ...padded(8, "new")].join("\n");
    expect(grown.length).toBeGreaterThan(10_000);
    expect(denialReason(await decision(grown))).toBe(APPEND_ONLY_REASON);
    // Append-only denies before the size check, so the size branch never runs and
    // records no marker: one prompt for append-only, no second prompt for size.
    expect(readdirSync(join(stateRoot, "session-1"))).not.toContain("exit-plan-size-asked");
  });
});

describe("size advisory", () => {
  const bigPlan = (seed: string) => seed + "x".repeat(10_001);

  it("denies a plan over 10k characters", async () => {
    expect(denialReason(await decision(bigPlan("a")))).toBe(sizeReason(0));
  });

  it("stays silent at exactly 10k characters", async () => {
    expect(await decision("x".repeat(10_000))).toBeNull();
  });

  it("re-arms while the rework stays over, with a still-over reason, then stops", async () => {
    expect(denialReason(await decision(bigPlan("a")))).toBe(sizeReason(0));
    expect(denialReason(await decision(bigPlan("b")))).toBe(sizeReason(1));
    expect(await decision(bigPlan("c"))).toBeNull();
  });

  it("does not spend a fire on a rework that lands under the threshold", async () => {
    expect((await decision(bigPlan("a")))?.permissionDecision).toBe("deny");
    expect(await decision("a short plan")).toBeNull();
    expect((await decision(bigPlan("b")))?.permissionDecision).toBe("deny");
    expect(await decision(bigPlan("c"))).toBeNull();
  });

  it("denies again in a different session", async () => {
    await decision(bigPlan("a"), "session-1");
    expect((await decision(bigPlan("a"), "session-2"))?.permissionDecision).toBe("deny");
  });

  it("stays spent when the marker holds the legacy pre-count value", async () => {
    await decision(bigPlan("a"));
    await Bun.write(join(stateRoot, "session-1", "exit-plan-size-asked"), "asked");
    expect(await decision(bigPlan("b"))).toBeNull();
  });

  it("gives the size reason, not the unchanged one, when the oversized plan repeats", async () => {
    expect((await decision(bigPlan("a")))?.permissionDecisionReason).toBe(sizeReason(0));
    expect((await decision(bigPlan("a")))?.permissionDecisionReason).toBe(sizeReason(1));
  });
});

// A size denial came from the gate, not the user, so it arms neither re-present rule.
describe("after a size denial", () => {
  const paragraph = (count: number, prefix: string) =>
    Array.from({ length: count }, (_, i) => `${prefix} ${i} ${"x".repeat(120)}`);
  const oversized = [...paragraph(77, "kept"), ...paragraph(3, "moved")].join("\n");
  const sidecarred = [...paragraph(77, "kept"), "Rationale: see plan-decisions.md."].join("\n");

  it("allows a resubmission that fits the limit while keeping most lines", async () => {
    expect(oversized.length).toBeGreaterThan(SIZE_THRESHOLD);
    expect(sidecarred.length).toBeLessThanOrEqual(SIZE_THRESHOLD);
    expect(denialReason(await decision(oversized))).toBe(sizeReason(0));
    expect(await decision(sidecarred)).toBeNull();
  });

  it("denies a repeat of the fitted plan as unchanged once it has reached the user", async () => {
    await decision(oversized);
    await decision(sidecarred);
    expect(denialReason(await decision(sidecarred))).toBe(DENY_REASON);
  });
});

// Every test above calls processInput directly, which proves the rules and not
// that a decision survives the trip out. A gate can decide correctly and still
// reach nobody, so drive the path the harness drives: spawn, parse, decide, print.
// The oversized rule needs no prior state, so one piped payload covers it.
describe("harness invocation", () => {
  it("emits the oversized decision when run as the harness runs it", async () => {
    const { stdout, stderr, exitCode } = await runGate(mockInput("x".repeat(10_001)));
    const emitted: unknown = JSON.parse(stdout);

    expect({ exitCode, stderr, decision: emitted }).toMatchInlineSnapshot(`
      {
        "decision": {
          "hookSpecificOutput": {
            "hookEventName": "PreToolUse",
            "permissionDecision": "deny",
            "permissionDecisionReason": "This plan exceeds 10k characters. Move supporting detail into <plan>-<topic>.md files the plan links (<plan>-decisions.md is the common one), or split the work into smaller plans.",
          },
        },
        "exitCode": 0,
        "stderr": "",
      }
    `);
  });
});

// The rules above decide inside one process. In production the gate is a fresh
// process per presentation and learns everything about the plan before it off
// disk, so a rule can hold in-process and still never decide anything. These are
// ExitPlanMode presentations recorded from real sessions, replayed one spawn per
// presentation against a shared marker root.
//
// The label carries the permissionDecision alongside the rule because the
// append-only rule shipped returning "ask", which ExitPlanMode discards, and so
// decided nothing for its first month. A label naming only the rule would have
// read as healthy throughout.
describe("recorded re-presents", () => {
  function rule(reason: string): string {
    if (reason === DENY_REASON) {
      return "unchanged";
    }
    if (reason === APPEND_ONLY_REASON) {
      return "append-only";
    }
    if (reason === sizeReason(0) || reason === sizeReason(1)) {
      return "size";
    }
    return "unrecognized";
  }

  function label(run: GateRun): string {
    if (run.exitCode !== 0 || run.stderr !== "") {
      return `gate failed (${run.exitCode}): ${run.stderr}`;
    }
    if (run.stdout.trim() === "") {
      return "allowed";
    }
    const { hookSpecificOutput } = GateOutput.parse(JSON.parse(run.stdout));
    const reason = hookSpecificOutput.permissionDecisionReason ?? "";
    return `${hookSpecificOutput.permissionDecision}:${rule(reason)}`;
  }

  it("decides every recorded presentation the same way across process boundaries", async () => {
    const replays = await Promise.all(
      recorded.sessions.map(async ({ session, date, presents }) => {
        const labels: string[] = [];
        for (const plan of presents) {
          // oxlint-disable-next-line no-await-in-loop -- the gate decides each presentation against the state the prior presentations left.
          labels.push(label(await runGate(mockInput(plan, session))));
        }
        return [`${date} ${session}`, labels] as const;
      }),
    );

    expect(Object.fromEntries(replays)).toMatchInlineSnapshot(`
      {
        "2026-07-10 a4b38156": [
          "allowed",
          "allowed",
          "allowed",
        ],
        "2026-07-19 dfdb8641": [
          "allowed",
          "allowed",
          "deny:unchanged",
          "deny:append-only",
        ],
        "2026-08-12 aeebf85d": [
          "allowed",
          "deny:size",
        ],
      }
    `);
  });
});

describe("fail open", () => {
  it("allows and skips state when session_id is missing", async () => {
    const input = mockInput("My plan");
    input.session_id = "";
    expect(await processInput(input, stateRoot)).toBeNull();
    expect(await processInput(input, stateRoot)).toBeNull();
    expect(readdirSync(stateRoot)).toEqual([]);
  });

  it("allows when tool_input has no plan string", async () => {
    const input = mockInput("unused");
    input.tool_input = {};
    expect(await processInput(input, stateRoot)).toBeNull();
  });

  it("allows when the stored hash is corrupt", async () => {
    await decision("My plan");
    await Bun.write(join(stateRoot, "session-1", "exit-plan-hash"), "not a real hash");
    expect(await decision("My plan")).toBeNull();
  });

  it("reports rather than swallows an unusable state root", async () => {
    await Bun.write(join(stateRoot, "blocked"), "");
    const blocked = join(stateRoot, "blocked", "nested");
    expect(processInput(mockInput("My plan"), blocked)).rejects.toBeInstanceOf(
      StateUnavailableError,
    );
  });
});

it("shares its size threshold with the size-counter mod", () => {
  expect(LIMIT).toBe(SIZE_THRESHOLD);
});
