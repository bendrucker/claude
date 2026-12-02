import { describe, expect, test } from "claude-code/testing";
import { commandOf, isProjectOf, pollOf } from "./poll.ts";

describe("pollOf", () => {
  test("a loop around glab api names the MR or pipeline it reads", () => {
    expect(
      pollOf(
        'until [ "$(glab api projects/:id/merge_requests/42 | jq -r .head_pipeline.status)" = success ]; do sleep 30; done',
      ),
    ).toEqual({ kind: "loop", target: { kind: "iid", iid: 42, project: undefined } });
    expect(
      pollOf(
        "for i in $(seq 20); do glab api 'projects/group%2Fapp/merge_requests/7/pipelines'; sleep 60; done",
      ),
    ).toEqual({ kind: "loop", target: { kind: "iid", iid: 7, project: "group/app" } });
    expect(
      pollOf("while true; do glab api projects/123/pipelines/9876 | jq .status; sleep 30; done"),
    ).toEqual({
      kind: "loop",
      target: { kind: "pipeline", id: 9876 },
    });
    expect(
      pollOf(
        'until glab api "projects/:id/pipelines?ref=feature-x&per_page=1" | grep -q success; do sleep 20; done',
      ),
    ).toEqual({ kind: "loop", target: { kind: "ref", ref: "feature-x" } });
    expect(
      pollOf("until glab api 'projects/:id/pipelines?sha=abc1234'; do sleep 20; done"),
    ).toEqual({ kind: "loop", target: { kind: "sha", sha: "abc1234" } });
  });

  test("glab ci status --live and a sleep before a read are polls", () => {
    expect(pollOf("glab ci status --live")).toEqual({ kind: "live", target: { kind: "branch" } });
    expect(pollOf("glab ci view -b feature-x -l")).toEqual({
      kind: "live",
      target: { kind: "ref", ref: "feature-x" },
    });
    expect(pollOf("sleep 30 && glab mr view 12 -R group/app")).toEqual({
      kind: "sleep",
      target: { kind: "iid", iid: 12, project: "group/app" },
    });
    expect(pollOf("sleep 60; glab ci get --pipeline-id 555 -F json")).toEqual({
      kind: "sleep",
      target: { kind: "pipeline", id: 555 },
    });
    expect(
      pollOf("sleep 60; glab mr view https://gitlab.com/g/app/-/merge_requests/3"),
    ).toMatchObject({
      kind: "sleep",
      target: { kind: "url", ref: { key: "gitlab.com/g/app!3" } },
    });
  });

  test("an API path outside MRs and pipelines is a poll the watcher cannot match", () => {
    expect(
      pollOf("until glab api projects/:id/jobs/77 | grep -q success; do sleep 10; done"),
    ).toEqual({
      kind: "loop",
      target: { kind: "other" },
    });
  });

  test("a single read, a sleep after it, and other glab commands are not polls", () => {
    expect(pollOf("glab ci status")).toBeUndefined();
    expect(pollOf("glab mr view 12 --comments")).toBeUndefined();
    expect(pollOf("glab api projects/:id/merge_requests/4; sleep 5")).toBeUndefined();
    expect(pollOf("sleep 5; glab mr create --fill")).toBeUndefined();
    expect(pollOf("sleep 5; glab ci trace 99")).toBeUndefined();
  });
});

describe("isProjectOf", () => {
  test("matches a numeric id, a path, or host and path, ignoring case", () => {
    const url = "https://gitlab.com/Group/App/-/merge_requests/3";
    expect(isProjectOf(url, 123, "123")).toBe(true);
    expect(isProjectOf(url, 123, "124")).toBe(false);
    expect(isProjectOf(url, 123, "group/app")).toBe(true);
    expect(isProjectOf(url, 123, "gitlab.com/group/app")).toBe(true);
    expect(isProjectOf(url, 123, "group/other")).toBe(false);
  });
});

describe("commandOf", () => {
  test("reads a Bash input's command", () => {
    expect(commandOf({ command: "ls" })).toBe("ls");
    expect(commandOf({ command: 1 })).toBeUndefined();
  });
});
