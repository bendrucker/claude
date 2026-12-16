import { describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PostToolUseFailureHookInput } from "@anthropic-ai/claude-agent-sdk";
import { $ } from "bun";
import {
  formatContext,
  gitNetworkSubcommand,
  hasSshAuthFailure,
  processInput,
  parseRepoState,
  readCredentialHelper,
  readRepoState,
  rewriteCommand,
  sshProviderOf,
} from "./https-fallback";
import type { GitReader, RepoState } from "./https-fallback";

process.env.CLAUDE_PLUGIN_OPTION_HTTPS_HOSTS = "github.com=gh, gitlab.com=glab,malformed";

const github = sshProviderOf("git@github.com:owner/repo.git");
const gitlab = sshProviderOf("git@gitlab.com:owner/repo.git");
if (!github || !gitlab) {
  throw new Error("provider table missing github.com or gitlab.com");
}

const SECRETIVE_FAILURE = [
  'sign_and_send_pubkey: signing failed for RSA "SHA256:abc" from agent: agent refused operation',
  "git@github.com: Permission denied (publickey).",
  "fatal: Could not read from remote repository.",
].join("\n");

const HOSTLESS_FAILURE =
  'sign_and_send_pubkey: signing failed for RSA "SHA256:abc" from agent: agent refused operation';

function mockInput(
  command: string,
  error: string,
  cwd = "/nonexistent",
): PostToolUseFailureHookInput {
  return {
    session_id: "test",
    hook_event_name: "PostToolUseFailure",
    tool_name: "Bash",
    tool_input: { command },
    tool_use_id: "test",
    error,
    transcript_path: "/tmp/transcript.json",
    cwd,
  };
}

describe("hasSshAuthFailure", () => {
  test.each<{ name: string; output: string; expected: boolean }>([
    { name: "secretive agent refusal", output: SECRETIVE_FAILURE, expected: true },
    {
      name: "bare publickey denial",
      output: "git@github.com: Permission denied (publickey).",
      expected: true,
    },
    {
      name: "signing failure alone",
      output: "sign_and_send_pubkey: signing failed for ED25519",
      expected: true,
    },
    {
      name: "network unreachable",
      output: "ssh: connect to host github.com port 22: Network is unreachable",
      expected: false,
    },
    {
      name: "merge conflict",
      output: "CONFLICT (content): Merge conflict in README.md",
      expected: false,
    },
    { name: "empty output", output: "", expected: false },
  ])("$name", ({ output, expected }) => {
    expect(hasSshAuthFailure(output)).toBe(expected);
  });
});

describe("gitNetworkSubcommand", () => {
  test.each<{ name: string; command: string; expected: string | null }>([
    { name: "bare fetch", command: "git fetch", expected: "fetch" },
    { name: "fetch with remote", command: "git fetch origin", expected: "fetch" },
    { name: "fetch all", command: "git fetch --all --prune", expected: "fetch" },
    { name: "pull with rebase", command: "git pull --rebase origin main", expected: "pull" },
    { name: "push with upstream", command: "git push -u origin HEAD", expected: "push" },
    { name: "push force", command: "git push --force-with-lease", expected: "push" },
    { name: "clone", command: "git clone git@github.com:owner/repo.git", expected: "clone" },
    { name: "ls-remote", command: "git ls-remote origin", expected: "ls-remote" },
    { name: "submodule update", command: "git submodule update --init", expected: "submodule" },
    { name: "-C before subcommand", command: "git -C /repo fetch origin", expected: "fetch" },
    { name: "-c before subcommand", command: "git -c core.pager=cat pull", expected: "pull" },
    { name: "--no-pager before subcommand", command: "git --no-pager fetch", expected: "fetch" },
    { name: "chained after cd", command: "cd /repo && git push origin main", expected: "push" },
    {
      name: "network op in a later segment",
      command: "git status && git push origin main",
      expected: "push",
    },
    { name: "every segment local-only", command: "git add -A && git commit -m x", expected: null },
    { name: "local-only status", command: "git status", expected: null },
    { name: "local-only commit", command: "git commit -m 'x'", expected: null },
    { name: "not git at all", command: "gh pr create", expected: null },
    {
      name: "value option swallows subcommand-lookalike",
      command: "git -C push status",
      expected: null,
    },
  ])("$name", ({ command, expected }) => {
    expect(gitNetworkSubcommand(command)).toBe(expected);
  });
});

describe("sshProviderOf", () => {
  test.each<{ name: string; text: string; expected: string | null }>([
    {
      name: "scp-style github remote",
      text: "git@github.com:bendrucker/claude.git",
      expected: "gh",
    },
    {
      name: "ssh:// github remote",
      text: "ssh://git@github.com/bendrucker/claude.git",
      expected: "gh",
    },
    {
      name: "ssh:// with port",
      text: "ssh://git@github.com:22/bendrucker/claude.git",
      expected: "gh",
    },
    {
      name: "scp-style gitlab remote",
      text: "git@gitlab.com:bendrucker/claude.git",
      expected: "glab",
    },
    {
      name: "ssh:// gitlab remote",
      text: "ssh://git@gitlab.com/bendrucker/claude.git",
      expected: "glab",
    },
    { name: "https remote", text: "https://github.com/bendrucker/claude.git", expected: null },
    {
      name: "unknown enterprise host",
      text: "git@github.example.com:owner/repo.git",
      expected: null,
    },
    {
      name: "lookalike subdomain of a known host",
      text: "git@gitlab.com.evil.example:owner/repo.git",
      expected: null,
    },
    { name: "no remote", text: "", expected: null },
  ])("$name", ({ text, expected }) => {
    expect(sshProviderOf(text)?.cli ?? null).toBe(expected);
  });
});

const githubRepo: RepoState = {
  remotes: { origin: "git@github.com:bendrucker/claude.git" },
  upstream: { remote: "origin", merge: "refs/heads/topic" },
};
const emptyRepo: RepoState = { remotes: {}, upstream: null };

describe("rewriteCommand", () => {
  test.each<{ name: string; command: string; target?: typeof gitlab; repo?: RepoState }>([
    { name: "bare pull", command: "git pull" },
    { name: "bare push", command: "git push" },
    { name: "fetch with remote", command: "git fetch origin" },
    { name: "fetch with refspec", command: "git fetch -q origin main" },
    { name: "push with upstream", command: "git push -u origin HEAD" },
    { name: "push with option value", command: "git push -o ci.skip origin topic" },
    { name: "clone over ssh", command: "git clone git@github.com:owner/repo.git" },
    { name: "ssh:// url", command: "git fetch ssh://git@github.com/owner/repo.git main" },
    { name: "-C prefix preserved", command: "git -C /repo fetch origin" },
    { name: "chained after cd", command: "cd /repo && git push origin main" },
    { name: "unknown remote", command: "git push origin main", repo: emptyRepo },
    {
      name: "targets the network op, not an earlier git",
      command: "git status && git push origin main && gh pr create",
    },
    {
      name: "gitlab push",
      command: "git push -u origin HEAD",
      target: gitlab,
      repo: { remotes: { origin: "git@gitlab.com:owner/repo.git" }, upstream: null },
    },
  ])("$name", ({ command, target, repo }) => {
    expect(
      rewriteCommand(command, target ?? github, repo ?? githubRepo)?.command,
    ).toMatchSnapshot();
  });

  test.each<{ name: string; command: string; repo?: RepoState }>([
    { name: "the line has no git invocation", command: "gh pr create" },
    { name: "a word merely contains git", command: "legit fetch" },
    { name: "no segment runs a network operation", command: "git add -A && git commit -m x" },
    { name: "a bare push has no readable remote", command: "git push", repo: emptyRepo },
    {
      name: "the remote points at another host",
      command: "git push origin",
      repo: { remotes: { origin: "git@gitlab.com:o/r.git" }, upstream: null },
    },
    {
      name: "a bare pull has no upstream",
      command: "git pull",
      repo: { ...githubRepo, upstream: null },
    },
    { name: "submodule update names no remote", command: "git submodule update" },
    { name: "fetch --all names every remote", command: "git fetch --all" },
  ])("returns null when $name", ({ command, repo }) => {
    expect(rewriteCommand(command, github, repo ?? githubRepo)).toBeNull();
  });

  test("drops --set-upstream, which would record the URL as the upstream", () => {
    expect(rewriteCommand("git push --set-upstream origin HEAD", github, githubRepo)?.command).toBe(
      "git push https://GITHUB.COM/bendrucker/claude.git HEAD",
    );
  });
});

describe("formatContext", () => {
  test.each<{ name: string; command: string; repo?: RepoState }>([
    { name: "push names the tracking-ref refresh", command: "git push -u origin HEAD" },
    { name: "fetch already refreshes tracking refs", command: "git fetch origin" },
    { name: "clone has no remote to refresh", command: "git clone git@github.com:owner/repo.git" },
    {
      name: "unknown remote asks for its path",
      command: "cd /repo && git push origin main",
      repo: emptyRepo,
    },
  ])("$name", ({ command, repo }) => {
    const retry = rewriteCommand(command, github, repo ?? githubRepo);
    if (!retry) {
      throw new Error("expected a retry");
    }
    expect(formatContext(retry, github)).toMatchSnapshot();
  });
});

function reader(
  repo: RepoState,
  helper = "!gh auth git-credential\n!glab auth git-credential",
): GitReader {
  return { repo: () => Promise.resolve(repo), credentialHelper: () => Promise.resolve(helper) };
}
const noRemotes = reader(emptyRepo);
const githubSshRemote = reader(githubRepo);

describe("processInput", () => {
  test("suggests the HTTPS retry for a Secretive refusal on a GitHub SSH clone", async () => {
    const result = await processInput(
      mockInput("git clone git@github.com:owner/repo.git", SECRETIVE_FAILURE),
      noRemotes,
    );
    expect(result).toMatchSnapshot();
  });

  test("suggests the glab-backed retry for a GitLab SSH push", async () => {
    const result = await processInput(
      mockInput("git push -u git@gitlab.com:owner/repo.git HEAD", SECRETIVE_FAILURE),
      noRemotes,
    );
    expect(result).toMatchSnapshot();
  });

  test.each<{ name: string; command: string; error: string }>([
    { name: "non-network git subcommand", command: "git status", error: SECRETIVE_FAILURE },
    {
      name: "unrelated failure",
      command: "git fetch git@github.com:owner/repo.git",
      error: "fatal: couldn't find remote ref main",
    },
    { name: "non-git command", command: "ssh git@github.com", error: SECRETIVE_FAILURE },
    {
      name: "host with no known CLI",
      command: "git fetch git@git.example.com:owner/repo.git",
      error: "git@git.example.com: Permission denied (publickey).",
    },
    {
      name: "commit signing refusal ahead of a push",
      command: "git commit -m x && git push git@github.com:owner/repo.git",
      error:
        "Couldn't sign message (signer): agent refused operation?\nfatal: failed to write commit object",
    },
  ])("stays silent for $name", async ({ command, error }) => {
    expect(await processInput(mockInput(command, error), noRemotes)).toBeNull();
  });

  test.each<{ name: string; command: string; error: string }>([
    {
      name: "cd into another repo",
      command: "cd /repo && git fetch -q origin",
      error: SECRETIVE_FAILURE,
    },
    {
      name: "-C into a worktree",
      command: "git -C /repo/wt push -u origin HEAD",
      error: SECRETIVE_FAILURE,
    },
    {
      name: "fetch chained before a switch",
      command: "git fetch origin main && git switch -c topic origin/main",
      error: SECRETIVE_FAILURE,
    },
    {
      name: "fetch after a local command",
      command: "ls; git fetch -q origin main",
      error: SECRETIVE_FAILURE,
    },
    {
      name: "agent unreachable",
      command: "git fetch -q origin main",
      error:
        'sign_and_send_pubkey: signing failed for ECDSA "x" from agent: communication with agent failed\ngit@github.com: Permission denied (publickey).',
    },
  ])(
    "resolves the host from the error when the cwd has no SSH remote: $name",
    async ({ command, error }) => {
      const result = await processInput(mockInput(command, error), noRemotes);
      const specific = result?.hookSpecificOutput;
      expect(
        specific?.hookEventName === "PostToolUseFailure" && specific.additionalContext,
      ).toContain("https://GITHUB.COM/");
    },
  );

  test("falls back to the manifest default when Claude Code exports no https_hosts option", async () => {
    const configured = process.env.CLAUDE_PLUGIN_OPTION_HTTPS_HOSTS;
    delete process.env.CLAUDE_PLUGIN_OPTION_HTTPS_HOSTS;
    try {
      const result = await processInput(
        mockInput("git fetch -q origin main", SECRETIVE_FAILURE),
        githubSshRemote,
      );
      expect(result).not.toBeNull();
    } finally {
      process.env.CLAUDE_PLUGIN_OPTION_HTTPS_HOSTS = configured;
    }
  });

  test.each<{ command: string; error: string; stage: string }>([
    { command: "git status", error: SECRETIVE_FAILURE, stage: "not-network" },
    { command: "git fetch", error: "fatal: couldn't find remote ref main", stage: "not-ssh-auth" },
    { command: "git fetch", error: HOSTLESS_FAILURE, stage: "no-provider" },
  ])("names the $stage stage when it stays silent", async ({ command, error, stage }) => {
    const stages: string[] = [];
    await processInput(mockInput(command, error), noRemotes, (s) => {
      stages.push(s);
    });
    expect(stages).toEqual([stage]);
  });

  test("stays silent when the command carries no command field", async () => {
    const input = { ...mockInput("git fetch", SECRETIVE_FAILURE), tool_input: {} };
    expect(await processInput(input, githubSshRemote)).toBeNull();
  });

  test("stays silent when a bare pull fails against an unrecognized remote", async () => {
    const unknownRemote = reader({
      remotes: { origin: "git@git.example.com:owner/repo.git" },
      upstream: null,
    });
    expect(await processInput(mockInput("git pull", HOSTLESS_FAILURE), unknownRemote)).toBeNull();
  });

  test.each<{ name: string; remotes: GitReader; expected: string }>([
    {
      name: "github remote routes through gh",
      remotes: githubSshRemote,
      expected: "git pull https://GITHUB.COM/bendrucker/claude.git refs/heads/topic",
    },
    {
      name: "gitlab remote routes through glab",
      remotes: reader({
        remotes: { origin: "git@gitlab.com:owner/repo.git" },
        upstream: { remote: "origin", merge: "refs/heads/main" },
      }),
      expected: "git pull https://GITLAB.COM/owner/repo.git refs/heads/main",
    },
  ])(
    "resolves the remote from the repo when the command names none: $name",
    async ({ remotes, expected }) => {
      const result = await processInput(mockInput("git pull", HOSTLESS_FAILURE), remotes);
      expect(result).not.toBeNull();
      const specific = result?.hookSpecificOutput;
      expect(
        specific?.hookEventName === "PostToolUseFailure" && specific.additionalContext,
      ).toContain(expected);
    },
  );
});

describe("credential helper", () => {
  test("stays silent when no helper for the host runs the provider CLI", async () => {
    const stages: string[] = [];
    const result = await processInput(
      mockInput("git push -u origin HEAD", SECRETIVE_FAILURE),
      reader(githubRepo, "osxkeychain"),
      (s) => {
        stages.push(s);
      },
    );
    expect(result).toBeNull();
    expect(stages).toEqual(["no-credential-helper"]);
  });

  test("reads empty for a host with no helper", async () => {
    expect(await readCredentialHelper("git.invalid")).not.toContain("auth git-credential");
  });
});

describe("parseRepoState", () => {
  test("reads remotes and the current branch's upstream, including dotted branch names", () => {
    const config = [
      "remote.origin.url git@github.com:owner/repo.git",
      "remote.fork.url git@github.com:me/repo.git",
      "branch.main.remote origin",
      "branch.main.merge refs/heads/main",
      "branch.feat.x.remote fork",
      "branch.feat.x.merge refs/heads/feat.x",
    ].join("\n");
    expect(parseRepoState(config, "feat.x")).toEqual({
      remotes: { origin: "git@github.com:owner/repo.git", fork: "git@github.com:me/repo.git" },
      upstream: { remote: "fork", merge: "refs/heads/feat.x" },
    });
  });

  test("has no upstream for a detached HEAD", () => {
    const config = "branch.main.remote origin\nbranch.main.merge refs/heads/main";
    expect(parseRepoState(config, "").upstream).toBeNull();
  });
});

describe("readRepoState", () => {
  test("returns nothing outside a repository", async () => {
    expect(await readRepoState(tmpdir())).toEqual({ remotes: {}, upstream: null });
  });

  test("reads a configured remote and upstream", async () => {
    const dir = await mkdtemp(join(tmpdir(), "https-fallback-"));
    await $`git init -q -b main ${dir}`.quiet();
    await $`git -C ${dir} remote add origin git@github.com:owner/repo.git`.quiet();
    await $`git -C ${dir} config branch.main.remote origin`.quiet();
    await $`git -C ${dir} config branch.main.merge refs/heads/main`.quiet();
    expect(await readRepoState(dir)).toEqual({
      remotes: { origin: "git@github.com:owner/repo.git" },
      upstream: { remote: "origin", merge: "refs/heads/main" },
    });
    await rm(dir, { recursive: true, force: true });
  });
});
