import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { currentBody } from "./current-body";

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
