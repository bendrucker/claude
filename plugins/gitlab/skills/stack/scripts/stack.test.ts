import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { $ } from "bun";
import type { MergeRequestDetail } from "../../../scripts/merge";
import { carriedMerge, discover, land, layerStatus, restack } from "./stack";
import type { Forge, LogEvent } from "./stack";

Object.assign(process.env, {
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_AUTHOR_NAME: "t",
  GIT_AUTHOR_EMAIL: "t@example.com",
  GIT_COMMITTER_NAME: "t",
  GIT_COMMITTER_EMAIL: "t@example.com",
});

let root = "";
let clone = "";
let helper = "";

const git = async (dir: string, ...args: string[]) =>
  (await $`git -C ${dir} ${args}`.quiet().text()).trim();
const sha = (dir: string, ref: string) => git(dir, "rev-parse", ref);
const subjects = async (range: string) =>
  (await git(clone, "log", "--format=%s", "--reverse", range)).split("\n").filter(Boolean);

async function commit(dir: string, file: string, text: string): Promise<string> {
  await Bun.write(join(dir, file), text);
  await git(dir, "add", file);
  await git(dir, "commit", "-qm", `${file}: ${text.trim()}`);
  return sha(dir, "HEAD");
}

/** Squash-merge a branch into main on the remote, as GitLab does. */
async function squashMerge(branch: string, opts: { deleteBranch: boolean }): Promise<void> {
  await git(helper, "fetch", "-q", "origin");
  await git(helper, "checkout", "-q", "-B", "main", "origin/main");
  await git(helper, "merge", "--squash", "-q", `origin/${branch}`);
  await git(helper, "commit", "-qm", `squash ${branch}`);
  await git(helper, "push", "-q", "origin", "main");
  if (opts.deleteBranch) {
    await git(helper, "push", "-q", "origin", "--delete", branch);
  }
}

function mr(iid: number, source: string, target: string, head: string): MergeRequestDetail {
  return {
    iid,
    state: "opened",
    draft: false,
    sha: head,
    source_branch: source,
    target_branch: target,
    detailed_merge_status: "mergeable",
    blocking_discussions_resolved: true,
    auto_merge_enabled: false,
    head_pipeline: null,
  };
}

/** An in-memory GitLab over the MRs, recording writes. */
function forge(mrs: MergeRequestDetail[], onArm?: (m: MergeRequestDetail) => Promise<void>) {
  const calls: string[] = [];
  const heads = new Map(mrs.map((m) => [m.iid, [m.sha ?? ""]]));
  const find = (iid: number) => {
    const m = mrs.find((x) => x.iid === iid);
    if (!m) {
      throw new Error(`no !${iid}`);
    }
    return m;
  };
  const api: Forge = {
    // GitLab reports the branch's current head while it exists.
    get: async (iid) => {
      const m = find(iid);
      const ref = $`git -C ${clone} rev-parse --verify --quiet origin/${m.source_branch}`;
      const head = (await ref.nothrow().quiet().text()).trim();
      return { ...m, sha: head === "" ? m.sha : head };
    },
    bySource: async (branch) => {
      const m =
        mrs.find((x) => x.source_branch === branch && x.state === "opened") ??
        mrs.find((x) => x.source_branch === branch);
      return m ? api.get(m.iid) : null;
    },
    byTarget: async (branch) =>
      Promise.all(
        mrs
          .filter((x) => x.target_branch === branch && x.state === "opened")
          .map((x) => api.get(x.iid)),
      ),
    byCommit: async (commitSha) => {
      const carried = await Promise.all(
        mrs.map(async (m) => {
          const tip = heads.get(m.iid)?.[0] ?? "";
          const r = await $`git -C ${clone} merge-base --is-ancestor ${commitSha} ${tip}`
            .nothrow()
            .quiet();
          return r.exitCode === 0;
        }),
      );
      // GitLab also links an MR's merge and squash commits to it.
      const landed = (m: MergeRequestDetail) =>
        m.merge_commit_sha === commitSha || m.squash_commit_sha === commitSha;
      return mrs
        .filter((m, i) => landed(m) || carried[i] === true)
        .map((m) => ({ iid: m.iid, state: m.state }));
    },
    heads: (iid) => Promise.resolve(heads.get(iid) ?? []),
    retarget: (iid, branch) => {
      calls.push(`retarget !${iid} ${branch}`);
      find(iid).target_branch = branch;
      return Promise.resolve();
    },
    arm: async (iid) => {
      calls.push(`arm !${iid}`);
      await onArm?.(find(iid));
    },
    note: (iid, body) => {
      calls.push(`note !${iid} ${body}`);
      return Promise.resolve();
    },
  };
  return { api, calls, find, heads };
}

/** main <- a (2 commits) <- b <- c, with c checked out in the clone. */
async function stack() {
  const a = mr(1, "a", "main", "");
  const b = mr(2, "b", "a", "");
  const c = mr(3, "c", "b", "");
  await git(clone, "checkout", "-qb", "a");
  await commit(clone, "a1.txt", "one\n");
  a.sha = await commit(clone, "a2.txt", "two\n");
  await git(clone, "checkout", "-qb", "b");
  b.sha = await commit(clone, "b.txt", "bee\n");
  await git(clone, "checkout", "-qb", "c");
  c.sha = await commit(clone, "c.txt", "sea\n");
  await git(clone, "push", "-q", "origin", "a", "b", "c");
  await git(clone, "branch", "-qD", "a", "b");
  return [a, b, c];
}

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), "stack-test-"));
  const origin = join(root, "origin.git");
  clone = join(root, "clone");
  helper = join(root, "helper");
  await $`git init -q --bare -b main ${origin}`.quiet();
  await $`git clone -q ${origin} ${clone}`.quiet();
  await commit(clone, "base.txt", "base\n");
  await git(clone, "push", "-q", "origin", "main");
  await $`git clone -q ${origin} ${helper}`.quiet();
  process.chdir(clone);
});

afterEach(async () => {
  process.chdir(tmpdir());
  await rm(root, { recursive: true, force: true });
});

const log = () => {
  const events: LogEvent[] = [];
  return { events, push: (e: LogEvent) => void events.push(e) };
};

describe("restack", () => {
  test("drops a squash-merged parent's commits after GitLab retargets the child", async () => {
    const mrs = await stack();
    await squashMerge("a", { deleteBranch: true });
    mrs[0]!.state = "merged";
    mrs[1]!.target_branch = "main";
    const { api, calls } = forge(mrs);
    const { events, push } = log();

    const found = await discover(api, mrs[2]!);
    expect(found.layers.map((l) => l.iid)).toEqual([2, 3]);
    const carried = async () => (await layerStatus(api, found)).map((l) => l.merged_parent);
    expect(await carried()).toEqual([1, 1]);
    expect(await restack(api, found, push)).toBe(true);
    expect(await carried()).toEqual([null, null]);

    expect(await subjects("origin/main..origin/b")).toEqual(["b.txt: bee"]);
    expect(await subjects("origin/main..origin/c")).toEqual(["b.txt: bee", "c.txt: sea"]);
    expect(await sha(clone, "HEAD")).toBe(await sha(clone, "origin/c"));
    expect(calls).toEqual([]);
    expect(events.map((e) => e.event)).toEqual(["rebased", "rebased"]);
  });

  test("retargets the child and deletes the parent branch when GitLab kept it", async () => {
    const mrs = await stack();
    await squashMerge("a", { deleteBranch: false });
    mrs[0]!.state = "merged";
    mrs[1]!.reviewers = [{ username: "priya" }];
    const { api, calls } = forge(mrs);
    const { events, push } = log();

    const found = await discover(api, mrs[1]!);
    expect(found.trunk).toBe("main");
    expect(await restack(api, found, push)).toBe(true);

    expect(calls).toEqual(["retarget !2 main", "note !2 /request_review @priya"]);
    expect(await subjects("origin/main..origin/b")).toEqual(["b.txt: bee"]);
    expect(events.at(-1)).toEqual({ event: "deleted", branch: "a" });
    expect(await git(clone, "ls-remote", "--heads", "origin", "a")).toBe("");
  });

  test("leaves a layer that is only behind the trunk", async () => {
    const mrs = await stack();
    await git(helper, "pull", "-q", "origin", "main");
    await commit(helper, "other.txt", "drift\n");
    await git(helper, "push", "-q", "origin", "main");
    const { api } = forge(mrs);
    const before = await sha(clone, "origin/a");
    const { events, push } = log();

    expect(await restack(api, await discover(api, mrs[0]!), push)).toBe(true);
    expect(await sha(clone, "origin/a")).toBe(before);
    expect(events).toEqual([]);
  });

  test("carries a parent's review fix up the stack", async () => {
    const mrs = await stack();
    const { api, heads } = forge(mrs);
    await git(helper, "fetch", "-q", "origin");
    await git(helper, "checkout", "-q", "-B", "a", "origin/a");
    const fix = await commit(helper, "a1.txt", "one, fixed\n");
    await git(helper, "push", "-q", "origin", "a");
    heads.set(1, [fix, mrs[0]!.sha ?? ""]);
    const { push } = log();

    expect(await restack(api, await discover(api, mrs[0]!), push)).toBe(true);
    expect(await subjects("origin/main..origin/c")).toEqual([
      "a1.txt: one",
      "a2.txt: two",
      "a1.txt: one, fixed",
      "b.txt: bee",
      "c.txt: sea",
    ]);
  });

  test("restacks every child of a merged parent", async () => {
    const mrs = await stack();
    await git(clone, "checkout", "-qb", "d", "origin/a");
    const d = mr(4, "d", "a", await commit(clone, "d.txt", "dee\n"));
    await git(clone, "push", "-q", "origin", "d");
    mrs.push(d);
    await squashMerge("a", { deleteBranch: false });
    mrs[0]!.state = "merged";
    const { api, calls } = forge(mrs);
    const { events, push } = log();

    const found = await discover(api, mrs[2]!);
    expect(found.layers.map((l) => l.iid)).toEqual([1, 2, 3, 4]);
    expect(await restack(api, found, push)).toBe(true);

    expect(calls.toSorted()).toEqual(["retarget !2 main", "retarget !4 main"]);
    expect(await subjects("origin/main..origin/b")).toEqual(["b.txt: bee"]);
    expect(await subjects("origin/main..origin/c")).toEqual(["b.txt: bee", "c.txt: sea"]);
    expect(await subjects("origin/main..origin/d")).toEqual(["d.txt: dee"]);
    expect(events.at(-1)).toEqual({ event: "deleted", branch: "a" });
  });

  test("finds the children GitLab retargeted from a merged parent's deleted branch", async () => {
    const mrs = await stack();
    await git(clone, "checkout", "-qb", "d", "origin/a");
    const d = mr(4, "d", "main", await commit(clone, "d.txt", "dee\n"));
    await git(clone, "push", "-q", "origin", "d");
    mrs.push(d);
    await squashMerge("a", { deleteBranch: true });
    mrs[0]!.state = "merged";
    mrs[1]!.target_branch = "main";
    const { api } = forge(mrs);
    const { push } = log();

    const found = await discover(api, await api.get(1));
    expect(found.layers.map((l) => l.iid).toSorted((x, y) => x - y)).toEqual([1, 2, 3, 4]);
    expect(await restack(api, found, push)).toBe(true);
    expect(await subjects("origin/main..origin/c")).toEqual(["b.txt: bee", "c.txt: sea"]);
    expect(await subjects("origin/main..origin/d")).toEqual(["d.txt: dee"]);
  });

  test("carries local commits that are not pushed yet", async () => {
    const mrs = await stack();
    await squashMerge("a", { deleteBranch: true });
    mrs[0]!.state = "merged";
    mrs[1]!.target_branch = "main";
    await git(clone, "checkout", "-qB", "b", "origin/b");
    await commit(clone, "b.txt", "bee, fixed\n");
    const { api } = forge(mrs);
    const { push } = log();

    expect(await restack(api, await discover(api, mrs[1]!), push)).toBe(true);
    expect(await subjects("origin/main..origin/b")).toEqual(["b.txt: bee", "b.txt: bee, fixed"]);
    expect(await sha(clone, "HEAD")).toBe(await sha(clone, "origin/b"));
  });

  test("stops on a conflict and leaves the rebase for the caller", async () => {
    const mrs = await stack();
    await squashMerge("a", { deleteBranch: true });
    await commit(helper, "b.txt", "main's bee\n");
    await git(helper, "push", "-q", "origin", "main");
    mrs[0]!.state = "merged";
    mrs[1]!.target_branch = "main";
    const { api } = forge(mrs);
    const { events, push } = log();

    expect(await restack(api, await discover(api, mrs[1]!), push)).toBe(false);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ event: "conflict", branch: "b" });
  });
});

describe("carriedMerge", () => {
  // A sibling MR merged into main, and the branch was rebased onto main fetched by URL, so
  // origin/main is stale and the sibling's landed commit sits between it and the branch.
  test.each<{ name: string; squash: boolean }>([
    { name: "squash", squash: true },
    { name: "merge commit", squash: false },
  ])("ignores a sibling's $name merge reached by rebasing onto main", async ({ squash }) => {
    await git(clone, "checkout", "-qb", "e");
    const e = mr(5, "e", "main", await commit(clone, "e.txt", "ee\n"));
    await git(clone, "push", "-q", "origin", "e");

    await git(helper, "fetch", "-q", "origin");
    await git(helper, "checkout", "-qb", "f", "origin/main");
    const f = mr(6, "f", "main", await commit(helper, "f.txt", "eff\n"));
    await git(helper, "push", "-q", "origin", "f");
    await git(helper, "checkout", "-q", "main");
    if (squash) {
      await git(helper, "merge", "--squash", "-q", "f");
      await git(helper, "commit", "-qm", "squash f");
      f.squash_commit_sha = await sha(helper, "HEAD");
    } else {
      await git(helper, "merge", "--no-ff", "-q", "-m", "merge f", "f");
      f.merge_commit_sha = await sha(helper, "HEAD");
    }
    await git(helper, "push", "-q", "origin", "main");
    f.state = "merged";

    await git(clone, "fetch", "-q", join(root, "origin.git"), "main");
    await git(clone, "rebase", "-q", "FETCH_HEAD");
    const { api } = forge([e, f]);

    expect(await carriedMerge(api, "main", "e", await sha(clone, "e"))).toBeNull();
  });

  test("names a squash-merged parent whose commits the branch still carries", async () => {
    const mrs = await stack();
    await squashMerge("a", { deleteBranch: true });
    mrs[0]!.state = "merged";
    mrs[0]!.squash_commit_sha = await sha(helper, "HEAD");
    mrs[1]!.target_branch = "main";
    await git(clone, "fetch", "-q", "--prune", "origin");
    await git(clone, "rebase", "-q", "origin/main");
    const { api } = forge(mrs);

    expect(await carriedMerge(api, "main", "b", await sha(clone, "origin/b"))).toEqual({
      iid: 2,
      parent: 1,
    });
  });
});

describe("land", () => {
  test("arms only the bottom layer and merges the stack in order", async () => {
    const mrs = await stack();
    const { api, calls } = forge(mrs, async (m) => {
      await squashMerge(m.source_branch, { deleteBranch: false });
      m.state = "merged";
    });
    const { events, push } = log();

    expect(
      await land(api, 3, { squash: true, intervalMs: 0, sleep: () => Promise.resolve() }, push),
    ).toBe(0);
    expect(calls).toEqual(["arm !1", "retarget !2 main", "arm !2", "retarget !3 main", "arm !3"]);
    expect(events.at(-1)).toEqual({ event: "done", top: 3 });
    await git(clone, "fetch", "-q", "origin");
    expect(await subjects("origin/main~3..origin/main")).toEqual([
      "squash a",
      "squash b",
      "squash c",
    ]);
  });
});
