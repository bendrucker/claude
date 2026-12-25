import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { $ } from "bun";
import { guard, pushedBranch } from "./push";
import type { Check } from "./push";

describe("pushedBranch", () => {
  test.each<{ name: string; command: string; branch: string | null }>([
    { name: "bare push", command: "git push", branch: "feature" },
    { name: "remote only", command: "git push -u origin", branch: "feature" },
    { name: "named branch", command: "git push --force-with-lease origin other", branch: "other" },
    { name: "refspec", command: "git push origin +refs/heads/other:other", branch: "other" },
    { name: "HEAD", command: "git push origin HEAD", branch: "feature" },
    { name: "after a commit", command: 'git commit -qm "x" && git push', branch: "feature" },
    { name: "delete", command: "git push origin --delete other", branch: null },
    { name: "tags", command: "git push --tags", branch: null },
    { name: "not a push", command: "git pull", branch: null },
  ])("$name", ({ command, branch }) => {
    expect(pushedBranch(command, "feature")).toBe(branch);
  });
});

describe("guard", () => {
  let dir = "";
  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), "push-guard-"));
    const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null" };
    await $`git init -q -b feature ${dir} && git -C ${dir} -c user.name=t -c user.email=t@example.com commit -q --allow-empty -m one`
      .env(env)
      .quiet();
  });
  afterAll(() => rm(dir, { recursive: true, force: true }));

  test("denies a push carrying a merged parent's commits", async () => {
    const seen: string[] = [];
    const check: Check = (branch) => {
      seen.push(branch);
      return Promise.resolve({ iid: 41, parent: 40 });
    };
    expect(await guard("git push", dir, check)).toContain("!40 already merged");
    expect(seen).toEqual(["feature"]);
  });

  test.each<{ name: string; check: Check }>([
    { name: "no merged parent", check: () => Promise.resolve(null) },
    { name: "a failed lookup", check: () => Promise.reject(new Error("offline")) },
  ])("allows $name", async ({ check }) => {
    expect(await guard("git push", dir, check)).toBeNull();
  });

  test("allows a branch with no local ref", async () => {
    expect(
      await guard("git push origin missing", dir, () => Promise.reject(new Error("x"))),
    ).toBeNull();
  });
});

describe("hook", () => {
  let root = "";
  let clone = "";
  const env = {
    ...process.env,
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_AUTHOR_NAME: "t",
    GIT_AUTHOR_EMAIL: "t@example.com",
    GIT_COMMITTER_NAME: "t",
    GIT_COMMITTER_EMAIL: "t@example.com",
  };
  const git = async (...args: string[]) =>
    (await $`git -C ${clone} ${args}`.env(env).quiet().text()).trim();
  const commit = async (name: string) => {
    await Bun.write(join(clone, name), name);
    await git("add", name);
    await git("commit", "-qm", name);
    return git("rev-parse", "HEAD");
  };

  // main <- parent (!1, squash-merged and deleted) <- middle (!2, retargeted to main) <- top (!3)
  beforeAll(async () => {
    root = mkdtempSync(join(tmpdir(), "push-hook-"));
    clone = join(root, "clone");
    await $`git init -q --bare -b main ${join(root, "origin.git")}`.env(env).quiet();
    await $`git clone -q ${join(root, "origin.git")} ${clone}`.env(env).quiet();
    await commit("base");
    await git("push", "-q", "origin", "main");
    await git("checkout", "-qb", "parent");
    const parent = await commit("parent");
    await git("checkout", "-qb", "middle");
    const middle = await commit("middle");
    await git("checkout", "-qb", "top");
    const top = await commit("top");
    await git("push", "-q", "origin", "middle", "top");
    await git("checkout", "-q", "main");
    await git("merge", "-q", "--squash", "parent");
    await git("commit", "-qm", "squash parent");
    await git("push", "-q", "origin", "main");
    const squash = await git("rev-parse", "HEAD");
    await git("checkout", "-qb", "updated", "middle");
    await git("merge", "-q", "--no-edit", "main");

    const mr = (iid: number, source: string, target: string, sha: string, extra = {}) =>
      JSON.stringify({
        iid,
        state: "opened",
        draft: false,
        sha,
        source_branch: source,
        target_branch: target,
        detailed_merge_status: "mergeable",
        blocking_discussions_resolved: true,
        head_pipeline: null,
        ...extra,
      });
    const listed = (iid: number) =>
      JSON.stringify([{ iid, source_project_id: 9, target_project_id: 9 }]);
    const stub = `#!/bin/sh
case "$*" in
  *"/merge_requests/1 "*) echo '${mr(1, "parent", "main", parent, { state: "merged", squash_commit_sha: squash })}' ;;
  *"/merge_requests/2 "*) echo '${mr(2, "middle", "main", middle)}' ;;
  *"/merge_requests/3 "*) echo '${mr(3, "top", "middle", top)}' ;;
  *"source_branch=middle -f state=opened"*) echo '${listed(2)}' ;;
  *"source_branch=top -f state=opened"*) echo '${listed(3)}' ;;
  *"commits/${parent}/"*) echo '[{"iid":1,"state":"merged"}]' ;;
  *"/repository/commits/"*) echo 'glab: 404 Commit Not Found (HTTP 404)' >&2; exit 1 ;;
  *) echo '[]' ;;
esac
`;
    await Bun.write(join(root, "bin", "glab"), stub);
    await $`chmod +x ${join(root, "bin", "glab")}`.quiet();
  });
  afterAll(() => rm(root, { recursive: true, force: true }));

  test.each<{ name: string; branch: string; head: string; denied: boolean }>([
    { name: "denies the retargeted layer", branch: "middle", head: "middle", denied: true },
    { name: "allows that layer once updated", branch: "middle", head: "updated", denied: false },
    { name: "allows the layer above it", branch: "top", head: "top", denied: false },
  ])("$name", async ({ branch, head, denied }) => {
    await git("checkout", "-q", "main");
    await git("branch", "-qf", branch, head);
    const input = JSON.stringify({
      session_id: "s",
      cwd: clone,
      hook_event_name: "PreToolUse",
      tool_name: "Bash",
      tool_input: { command: `git push origin ${branch}` },
    });
    const out = await $`bun ${join(import.meta.dirname, "push.ts")} < ${Buffer.from(input)}`
      .env({ ...env, PATH: `${join(root, "bin")}:${process.env.PATH}` })
      .quiet()
      .text();
    expect(out.includes("!1 already merged")).toBe(denied);
    expect(out === "").toBe(!denied);
  });
});
