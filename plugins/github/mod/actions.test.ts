import { describe, expect, test } from "claude-code/testing";
import { mergeModeOf, methodFlagOf, rerunIdsOf } from "./actions.ts";

type Gate = Parameters<typeof mergeModeOf>[0];

const open: Gate = {
  state: "OPEN",
  block: "none",
  phase: "passing",
  reviewDecision: "APPROVED",
  merging: { kind: "none", hasQueue: false },
};
const snapshot = (fields: Partial<Gate>): Gate => ({ ...open, ...fields });

describe("mergeModeOf", () => {
  test("offers no merge that GitHub would refuse or that already runs", () => {
    expect(mergeModeOf(snapshot({ block: "conflict" }))).toBeUndefined();
    expect(mergeModeOf(snapshot({ phase: "failing" }))).toBeUndefined();
    expect(mergeModeOf(snapshot({ reviewDecision: "CHANGES_REQUESTED" }))).toBeUndefined();
    expect(mergeModeOf(snapshot({ merging: { kind: "auto", hasQueue: false } }))).toBeUndefined();
    expect(mergeModeOf(snapshot({ state: "MERGED" }))).toBeUndefined();
  });

  test("waits on requirements through auto-merge", () => {
    expect(mergeModeOf(snapshot({}))).toBe("now");
    expect(mergeModeOf(snapshot({ phase: "pending" }))).toBe("auto");
    expect(mergeModeOf(snapshot({ block: "behind" }))).toBe("auto");
    expect(mergeModeOf(snapshot({ reviewDecision: "REVIEW_REQUIRED" }))).toBe("auto");
    expect(mergeModeOf(snapshot({ merging: { kind: "none", hasQueue: true } }))).toBe("queue");
  });
});

describe("methodFlagOf", () => {
  test("prefers squash, then a merge commit, then rebase", () => {
    expect(methodFlagOf("false\ntrue\ntrue\n")).toBe("--merge");
    expect(methodFlagOf("false\nfalse\ntrue\n")).toBe("--rebase");
    expect(methodFlagOf("false\nfalse\nfalse\n")).toBeUndefined();
  });
});

describe("rerunIdsOf", () => {
  test("keeps failed and timed-out runs, skipping cancelled ones and stray lines", () => {
    const stdout = "1\tfailure\n2\tcancelled\n3\ttimed_out\nnull\tfailure\n4\tstartup_failure\n";
    expect(rerunIdsOf(stdout)).toEqual(["1", "3", "4"]);
  });
});
