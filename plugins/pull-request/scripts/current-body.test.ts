import { describe, expect, test } from "bun:test";
import { remoteCli } from "./current-body";

describe("remoteCli", () => {
  test.each<{ name: string; remote: string | null; expected: "gh" | "glab" }>([
    { name: "GitHub over SSH", remote: "git@github.com:o/r.git", expected: "gh" },
    { name: "gitlab.com over HTTPS", remote: "https://gitlab.com/g/p.git", expected: "glab" },
    { name: "self-hosted GitLab", remote: "git@gitlab.example.com:g/p.git", expected: "glab" },
    { name: "no origin", remote: null, expected: "gh" },
  ])("$name", ({ remote, expected }) => {
    expect(remoteCli(remote)).toBe(expected);
  });
});
