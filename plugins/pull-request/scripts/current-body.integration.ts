import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { branchBody, currentBody } from "./current-body";

// Reads a merged PR in this repo through the real `gh`, the way the hook does
// before measuring an edit against the body already on the PR.
test("reads the body a gh pr edit would replace", async () => {
  const repo = "bendrucker/claude";
  const expected = spawnSync(
    "gh",
    ["pr", "view", "2237", "--repo", repo, "--json", "body", "-q", ".body"],
    {
      encoding: "utf8",
    },
  ).stdout;
  const body = await currentBody(`gh pr edit 2237 --repo ${repo} --body-file b.md`, process.cwd());
  expect(body).not.toBeNull();
  expect(`${body}\n`).toBe(expected);
});

// Runs the real `glab` against a fake GitLab API, since reading an MR by branch
// needs a token. An isolated glab config points the remote's host at the fake.
test("reads the branch's MR body through glab on a GitLab remote", async () => {
  const description = "The MR body already on GitLab.";
  const mr = { id: 1, iid: 7, project_id: 1, source_branch: "topic", state: "opened", description };
  using server = Bun.serve({
    port: 0,
    fetch(request) {
      const path = new URL(request.url).pathname;
      if (path.endsWith("/merge_requests")) {
        return Response.json([mr]);
      }
      if (path.includes("/merge_requests/7")) {
        return Response.json(mr);
      }
      return Response.json({});
    },
  });
  const root = await mkdtemp(join(tmpdir(), "branch-body-"));
  const host = "gitlab.example.com";
  const config = join(root, "glab");
  const repo = join(root, "repo");
  const env = { ...process.env, GLAB_CONFIG_DIR: config };
  try {
    await Bun.$`git init -q -b topic ${repo}`.quiet();
    await Bun.$`git -C ${repo} remote add origin https://${host}/g/p.git`.quiet();
    await Bun.$`glab config set token test --host ${host}`.env(env).quiet();
    await Bun.$`glab config set api_host localhost:${server.port} --host ${host}`.env(env).quiet();
    await Bun.$`glab config set api_protocol http --host ${host}`.env(env).quiet();
    process.env.GLAB_CONFIG_DIR = config;
    expect(await branchBody(repo)).toBe(description);
  } finally {
    delete process.env.GLAB_CONFIG_DIR;
    await rm(root, { recursive: true, force: true });
  }
});
