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
