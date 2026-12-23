import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { $ } from "bun";
import {
  artifactSlug,
  expired,
  fetchRuns,
  formatRef,
  listRefs,
  parseRef,
  prune,
  publish,
  suiteSlug,
} from "./published";

describe("refs", () => {
  test("round-trip a ref", () => {
    const ref = { date: "2026-12-17", runId: "50056255854", slug: "pull-request-evals-create" };
    expect(formatRef(ref)).toBe(
      "refs/eval-results/2026-12-17/50056255854/pull-request-evals-create",
    );
    expect(parseRef(formatRef(ref))).toEqual(ref);
  });

  test("reject a ref outside the layout", () => {
    expect(parseRef("refs/heads/main")).toBeUndefined();
    expect(parseRef("refs/eval-results/2026-12-17/abc/x")).toBeUndefined();
  });

  test("slug a suite the way eval.yml names its artifact", () => {
    expect(suiteSlug("plugins/pull-request/evals/create")).toBe("pull-request-evals-create");
    expect(suiteSlug("evals/user/ship/")).toBe("user-ship");
  });

  test("read the slug from an artifact name only for its run", () => {
    expect(artifactSlug("eval-pull-request-evals-create-42", "42")).toBe(
      "pull-request-evals-create",
    );
    expect(artifactSlug("eval-pull-request-evals-create-42", "43")).toBeUndefined();
    expect(artifactSlug("coverage-42", "42")).toBeUndefined();
  });

  test("expire a ref past the window, not on its last day", () => {
    const now = new Date("2026-12-17T12:00:00Z");
    expect(expired({ date: "2026-09-18", runId: "1", slug: "s" }, now)).toBe(false);
    expect(expired({ date: "2026-09-17", runId: "1", slug: "s" }, now)).toBe(true);
  });
});

/** Writes the trees for one path directly, since `git add` refuses a `.git` directory. */
async function nest(repo: string, entry: string, parts: string[]): Promise<string> {
  const line = Buffer.from(`${entry}\t${parts.at(-1)}\n`);
  const tree = `040000 tree ${(await $`git mktree < ${line}`.cwd(repo).text()).trim()}`;
  return parts.length === 1 ? tree : nest(repo, tree, parts.slice(0, -1));
}

describe("publish and fetch", () => {
  let repo: string;
  let remote: string;
  let artifact: string;
  const git = "-c commit.gpgsign=false -c user.name=t -c user.email=t@t";

  beforeAll(async () => {
    // A pre-commit hook exports GIT_DIR and GIT_INDEX_FILE, which would point the fixture repo's git at the outer one.
    for (const key of Object.keys(process.env)) {
      if (key.startsWith("GIT_")) {
        delete process.env[key];
      }
    }
    remote = mkdtempSync(join(tmpdir(), "published-remote-"));
    await $`git init -q --bare`.cwd(remote).quiet();
    repo = mkdtempSync(join(tmpdir(), "published-repo-"));
    await Bun.write(join(repo, "plugins/p/evals/s/one/case.yaml"), "plugins: [../../..]\n");
    await Bun.write(join(repo, ".gitignore"), "results/\n");
    await $`git init -q && git add -A && git ${{ raw: git }} commit -qm init && git remote add origin ${remote} && git push -q origin HEAD:main`
      .cwd(repo)
      .quiet();
    artifact = mkdtempSync(join(tmpdir(), "published-artifact-"));
    const run = join(artifact, "eval-p-evals-s-7", "2026-12-17T00-00-00Z");
    await Bun.write(join(run, "aggregate-result.json"), '{"cases":[]}');
    await Bun.write(join(run, "traces/one-with-0.jsonl"), '{"type":"result","result":"hi"}\n');
  });

  test("publish a run to its ref and fetch it back into the suite's results", async () => {
    const published = await publish(repo, { runId: "7", date: "2026-12-17" }, [
      { slug: "p-evals-s", dir: join(artifact, "eval-p-evals-s-7") },
    ]);
    expect(published.map((p) => [p.suite, p.ref])).toEqual([
      ["plugins/p/evals/s", "refs/eval-results/2026-12-17/7/p-evals-s"],
    ]);

    const clone = mkdtempSync(join(tmpdir(), "published-clone-"));
    await $`git clone -q ${remote} ${clone}`.quiet();
    const fetched = await fetchRuns(clone, ["7", "8"]);
    const run = join(clone, "plugins/p/evals/s/results/2026-12-17T00-00-00Z");
    expect(fetched).toEqual(
      new Map([
        ["7", [join(run, "aggregate-result.json")]],
        ["8", []],
      ]),
    );
    expect(await Bun.file(join(run, "traces/one-with-0.jsonl")).text()).toContain("hi");
  });

  test.each([
    { name: "a path outside the suite", mode: "100644", path: "evals/native/compare.ts" },
    { name: "another suite's results", mode: "100644", path: "plugins/p/evals/t/results/r/x" },
    { name: "a symlink", mode: "120000", path: "plugins/p/evals/s/results/r/x" },
    { name: "a git directory", mode: "100644", path: "plugins/p/evals/s/results/.git/x" },
  ])("refuse to extract a ref holding $name", async ({ mode, path }) => {
    const target = Buffer.from("planted");
    const blob = await $`git hash-object -w --stdin < ${target}`.cwd(remote).text();
    const tree = await nest(remote, `${mode} blob ${blob.trim()}`, path.split("/"));
    const commit = await $`git ${{ raw: git }} commit-tree ${tree.split(" ")[2]} -m planted`
      .cwd(remote)
      .text();
    const ref = "refs/eval-results/2026-12-17/66/p-evals-s";
    await $`git update-ref ${ref} ${commit.trim()}`.cwd(remote);
    const clone = mkdtempSync(join(tmpdir(), "published-clone-"));
    await $`git clone -q ${remote} ${clone}`.quiet();

    const failure = await fetchRuns(clone, ["66"]).then(
      () => undefined,
      (error: unknown) => error,
    );
    await $`git update-ref -d ${ref}`.cwd(remote);
    expect(String(failure)).toContain(`${ref} holds "${path}"`);
    expect(await $`git status --porcelain --ignored`.cwd(clone).text()).toBe("");
  });

  test("refuse an artifact holding a secret value or matching no suite", async () => {
    const secret = "sk-ant-oat01-not-a-real-token";
    await Bun.write(join(artifact, "eval-p-evals-s-9", "r/traces/x-with-0.jsonl"), secret);
    expect(
      publish(
        repo,
        { runId: "9", date: "2026-12-17" },
        [{ slug: "p-evals-s", dir: join(artifact, "eval-p-evals-s-9") }],
        { secrets: [secret] },
      ),
    ).rejects.toThrow("holds a secret value in r/traces/x-with-0.jsonl");
    expect(
      publish(repo, { runId: "9", date: "2026-12-17" }, [{ slug: "nope", dir: artifact }]),
    ).rejects.toThrow("no suite matches artifact slug nope");
    expect((await listRefs(repo)).map((r) => r.runId)).not.toContain("9");
  });

  test("prune refs past the retention window", async () => {
    await publish(repo, { runId: "1", date: "2026-01-01" }, [
      { slug: "p-evals-s", dir: join(artifact, "eval-p-evals-s-7") },
    ]);
    const pruned = await prune(repo, new Date("2026-12-17T00:00:00Z"));
    expect(pruned).toEqual(["refs/eval-results/2026-01-01/1/p-evals-s"]);
    expect((await listRefs(repo)).map((r) => r.runId)).toEqual(["7"]);
  });
});
