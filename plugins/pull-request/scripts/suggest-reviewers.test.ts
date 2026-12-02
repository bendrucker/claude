import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { execSync } from "node:child_process";
import { mkdtempSync, realpathSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  areaRefs,
  blameOwners,
  changedFiles,
  lineWeight,
  selfIdentities,
  suggestReviewers,
} from "./suggest-reviewers";

const ME = { name: "Me Dev", email: "me@example.com" };
const OTHER = { name: "Other Dev", email: "other@example.com" };
const STALE = { name: "Stale Dev", email: "stale@example.com" };
const DAY = 86_400;

describe("suggest-reviewers", () => {
  let dir: string;

  function git(args: string): string {
    return execSync(`git ${args}`, { cwd: dir, encoding: "utf-8", stdio: "pipe" }).trim();
  }

  async function commit(
    file: string,
    content: string,
    author: typeof ME,
    subject: string,
    date?: string,
  ): Promise<void> {
    await Bun.write(join(dir, file), content);
    git(`add "${file}"`);
    const env = date == null ? "" : `GIT_AUTHOR_DATE="${date}" GIT_COMMITTER_DATE="${date}" `;
    execSync(`${env}git commit -q --author="${author.name} <${author.email}>" -m "${subject}"`, {
      cwd: dir,
      stdio: "pipe",
    });
  }

  beforeEach(() => {
    dir = realpathSync(mkdtempSync(join(tmpdir(), "suggest-reviewers-")));
    git("init -q");
    git("symbolic-ref HEAD refs/heads/main");
    git(`config user.name "${ME.name}"`);
    git(`config user.email "${ME.email}"`);
    git("config commit.gpgsign false");
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("ranks blame owners and excludes you", async () => {
    await commit("foo.txt", "a\nb\nc\nd\n", OTHER, "feat: add foo (#10)");
    git("checkout -q -b feature");
    await commit("foo.txt", "a\nb\nc\nd\ne\n", ME, "tweak foo");

    const result = suggestReviewers(dir, "main");
    expect(result.owners).toEqual([{ name: OTHER.name, email: OTHER.email, lines: 4, score: 4 }]);
    expect(result.soleAuthor).toBe(false);
    expect(result.areaRefs).toEqual(["#10"]);
  });

  it("decays line weight after the grace period", () => {
    const now = 1_000 * DAY;
    expect(lineWeight(now - 10 * DAY, now)).toBe(1);
    expect(lineWeight(now - 120 * DAY, now)).toBeCloseTo(0.5);
    expect(lineWeight(now - 390 * DAY, now)).toBeCloseTo(1 / 16);
  });

  it("ranks a recent small owner above a stale large one", async () => {
    await commit("foo.txt", "a\nb\nc\nd\ne\nf\ng\nh\n", STALE, "add foo", "2024-01-01T00:00:00Z");
    await commit("foo.txt", "a\nb\nc\nd\ne\nf\ng\nX\n", OTHER, "fix foo");
    await commit("bar.txt", "z\n", STALE, "keep stale active");

    const owners = blameOwners(["foo.txt"], selfIdentities(dir), dir);
    expect(owners.map((o) => [o.email, o.lines])).toEqual([
      [OTHER.email, 1],
      [STALE.email, 7],
    ]);
  });

  it("drops owners with no recent commits anywhere in the repo", async () => {
    await commit("foo.txt", "a\nb\nc\n", STALE, "add foo", "2024-01-01T00:00:00Z");
    await commit("bar.txt", "z\n", OTHER, "add bar");
    git("checkout -q -b feature");
    await commit("foo.txt", "a\nb\nc\nd\n", ME, "extend foo");

    const result = suggestReviewers(dir, "main");
    expect(result.owners).toHaveLength(0);
    expect(result.soleAuthor).toBe(true);
  });

  it("flags sole authorship when only you touched the area", async () => {
    await commit("foo.txt", "a\nb\n", ME, "feat: add foo (#7)");
    git("checkout -q -b feature");
    await commit("foo.txt", "a\nb\nc\n", ME, "extend foo");

    const result = suggestReviewers(dir, "main");
    expect(result.owners).toHaveLength(0);
    expect(result.soleAuthor).toBe(true);
    expect(result.areaRefs).toEqual(["#7"]);
  });

  it("parses GitLab MR refs from in-area history", async () => {
    await commit("foo.txt", "a\n", OTHER, "feat: add foo\n\nSee merge request grp/proj!45");
    git("checkout -q -b feature");
    await commit("foo.txt", "a\nb\n", ME, "extend foo");

    expect(areaRefs(["foo.txt"], dir, "main")).toEqual(["!45"]);
  });

  it("excludes your name even when committed under a different email", async () => {
    await commit("foo.txt", "a\nb\n", { name: ME.name, email: "alias@example.com" }, "feat: foo");
    expect(blameOwners(["foo.txt"], selfIdentities(dir), dir)).toHaveLength(0);
  });

  it("ignores files deleted at HEAD", async () => {
    await commit("gone.txt", "x\n", OTHER, "add gone");
    git("checkout -q -b feature");
    git("rm -q gone.txt");
    git('commit -m "remove gone"');

    expect(changedFiles(dir, "main")).toEqual([]);
  });
});
