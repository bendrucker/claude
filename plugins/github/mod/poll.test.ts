import { describe, expect, test } from "claude-code/testing";
import { commandOf, isRepoOf, pollOf } from "./poll.ts";

describe("pollOf", () => {
  test("a sleep before a check is a poll of the branch's PR", () => {
    expect(pollOf("sleep 20; gh pr checks --watch --fail-fast")).toEqual({
      kind: "watch",
      target: { kind: "branch" },
    });
    expect(pollOf("sleep 30 && gh pr view --json state")).toEqual({
      kind: "sleep",
      target: { kind: "branch" },
    });
  });

  test("--watch names the PR it waits on, past valued flags", () => {
    expect(pollOf("gh pr checks 2063 --watch --interval 30 2>&1 | tail -25")).toEqual({
      kind: "watch",
      target: { kind: "number", pr: 2063, repo: undefined },
    });
    expect(pollOf("gh pr checks -R bendrucker/claude --watch 12")).toEqual({
      kind: "watch",
      target: { kind: "number", pr: 12, repo: "bendrucker/claude" },
    });
    expect(pollOf("gh pr checks --repo=o/r -i 10 --watch #7")).toEqual({
      kind: "watch",
      target: { kind: "number", pr: 7, repo: "o/r" },
    });
  });

  test("a loop around a read inside a substitution is a poll", () => {
    const command =
      'until [ "$(gh pr view 2048 --repo bendrucker/claude --json state --jq .state)" != OPEN ]; do sleep 20; done';
    expect(pollOf(command)).toEqual({
      kind: "loop",
      target: { kind: "number", pr: 2048, repo: "bendrucker/claude" },
    });
    expect(
      pollOf(
        "for i in $(seq 1 30); do n=$(gh pr checks 1065 | wc -l); [ $n -gt 0 ] && break; sleep 10; done",
      ),
    ).toMatchObject({ kind: "loop", target: { kind: "number", pr: 1065 } });
  });

  test("a URL selector carries its repository", () => {
    expect(pollOf("sleep 60; gh pr checks https://github.com/o/r/pull/9")).toMatchObject({
      kind: "sleep",
      target: { kind: "url", ref: { key: "github.com/o/r#9" } },
    });
  });

  test("a branch-name selector is a poll the watcher cannot match", () => {
    expect(pollOf("gh pr checks feature-x --watch")).toEqual({
      kind: "watch",
      target: { kind: "other", selector: "feature-x" },
    });
  });

  test("a single read, a sleep after it, and other gh commands are not polls", () => {
    expect(pollOf("gh pr checks 2022")).toBeUndefined();
    expect(pollOf("gh pr view 12 --comments")).toBeUndefined();
    expect(pollOf("gh pr checks 12; sleep 5")).toBeUndefined();
    expect(pollOf("sleep 5; gh run view 123 --log-failed")).toBeUndefined();
    expect(pollOf("gh run watch 42673594785")).toBeUndefined();
    expect(pollOf("sleepy=1 gh pr checks 3")).toBeUndefined();
  });
});

describe("isRepoOf", () => {
  test("matches owner/repo or host/owner/repo, ignoring case", () => {
    const url = "https://github.com/Owner/Repo/pull/3";
    expect(isRepoOf(url, "owner/repo")).toBe(true);
    expect(isRepoOf(url, "github.com/owner/repo")).toBe(true);
    expect(isRepoOf(url, "owner/other")).toBe(false);
  });
});

describe("commandOf", () => {
  test("reads a Bash input's command", () => {
    expect(commandOf({ command: "ls" })).toBe("ls");
    expect(commandOf({ command: 1 })).toBeUndefined();
    expect(commandOf(null)).toBeUndefined();
  });
});
