import { describe, expect, test } from "bun:test";
import { remoteCli } from "./current-body";

describe("remoteCli", () => {
  test.each<{ name: string; remote: string | null; expected: "gh" | "glab" }>([
    { name: "GitHub over SSH", remote: "git@github.com:o/r.git", expected: "gh" },
    { name: "gitlab.com over HTTPS", remote: "https://gitlab.com/g/p.git", expected: "glab" },
    { name: "self-hosted GitLab", remote: "git@gitlab.example.com:g/p.git", expected: "glab" },
    {
      name: "GitHub repo named for GitLab",
      remote: "git@github.com:acme/gitlab-tools.git",
      expected: "gh",
    },
    {
      name: "GitHub over HTTPS, repo named for GitLab",
      remote: "https://github.com/acme/gitlab-tools",
      expected: "gh",
    },
    { name: "GitLab over ssh://", remote: "ssh://git@gitlab.com/g/p.git", expected: "glab" },
    { name: "scp-style GitLab without a user", remote: "gitlab.com:g/p.git", expected: "glab" },
    { name: "no origin", remote: null, expected: "gh" },
  ])("$name", ({ remote, expected }) => {
    expect(remoteCli(remote)).toBe(expected);
  });
});
