#!/usr/bin/env bun

import type {
  PostToolUseFailureHookInput,
  SyncHookJSONOutput,
} from "@anthropic-ai/claude-agent-sdk";
import { $ } from "bun";
import manifest from "../.claude-plugin/plugin.json";
import { BashInput, PostToolUseFailure } from "./hook-input";
import { timeHook } from "./hook-metrics";
import { hasSigningRefusal } from "./signing-refusal";

/**
 * Secretive gates every signature behind Touch ID, so an unattended `ssh` gets
 * `agent refused operation` instead of a signature. A key that never reached the
 * agent produces the plain publickey denial, which HTTPS also resolves.
 */
const SSH_AUTH_SIGNATURES = [
  "agent refused operation",
  "Permission denied (publickey)",
  "sign_and_send_pubkey: signing failed",
];

const NETWORK_SUBCOMMANDS = new Set([
  "clone",
  "fetch",
  "ls-remote",
  "pull",
  "push",
  "remote",
  "submodule",
]);

/** `git` options that consume the following argument, so it is not the subcommand. */
const VALUE_OPTIONS = new Set([
  "-C",
  "-c",
  "--git-dir",
  "--work-tree",
  "--namespace",
  "--exec-path",
]);

/** Subcommand options that consume the following argument. That argument is not a remote or refspec. */
const SUBCOMMAND_VALUE_OPTIONS = new Set([
  "-o",
  "--push-option",
  "--repo",
  "--receive-pack",
  "--exec",
  "--upload-pack",
  "-j",
  "--jobs",
  "--depth",
  "--deepen",
  "--shallow-since",
  "--shallow-exclude",
  "--negotiation-tip",
  "--server-option",
]);

const UPSTREAM_FLAGS = new Set(["-u", "--set-upstream"]);

const REMOTE_SUBCOMMANDS = new Set(["fetch", "ls-remote", "pull", "push"]);

/** Fetch options that name several remotes at once, which a single URL cannot replace. */
const MULTI_REMOTE_FLAGS = new Set(["--all", "--multiple"]);

/** Placeholder path for a remote the hook could not read, such as one in a directory the command `cd`s into. */
export const UNKNOWN_PATH = "<owner>/<repo>.git";

export interface Upstream {
  remote: string;
  merge: string;
}

export interface RepoState {
  remotes: Record<string, string>;
  upstream: Upstream | null;
}

export interface GitReader {
  repo(cwd: string): Promise<RepoState>;
  credentialHelper(host: string): Promise<string>;
}

export interface Retry {
  command: string;
  /** The configured remote the URL replaces. The retry leaves its remote-tracking refs alone. */
  remote: string | null;
  url: string;
}

export interface Provider {
  host: string;
  cli: string;
  patterns: RegExp[];
}

function provider(host: string, cli: string): Provider {
  const escaped = host.replaceAll(".", String.raw`\.`);
  return {
    host,
    cli,
    patterns: [
      new RegExp(String.raw`\bgit@${escaped}:`),
      new RegExp(String.raw`\bssh://git@${escaped}[:/]`),
    ],
  };
}

/**
 * Parses the `https_hosts` option: comma-separated `host=cli` pairs naming hosts
 * whose CLI holds HTTPS credentials. The hook stays silent for a host absent here,
 * since no known credential helper could authenticate the retry.
 */
export function parseHosts(spec: string): Provider[] {
  return spec.split(",").flatMap((pair) => {
    const [host = "", cli = ""] = pair.split("=").map((part) => part.trim());
    return host !== "" && cli !== "" ? [provider(host, cli)] : [];
  });
}

function configuredProviders(): Provider[] {
  return parseHosts(
    process.env.CLAUDE_PLUGIN_OPTION_HTTPS_HOSTS ?? manifest.userConfig.https_hosts.default,
  );
}

/**
 * Uppercasing the host keeps a case-sensitive `url.*.insteadOf` prefix such as
 * `https://github.com/` from sending the retry back to SSH, while credential
 * helper matching compares hosts case-insensitively.
 */
export function httpsUrl({ host }: Provider, path: string): string {
  return `https://${host.toUpperCase()}/${path}`;
}

/** Returns the repository path of a provider's SSH URL, or null for any other text. */
export function sshPath(url: string, { host }: Provider): string | null {
  const escaped = host.replaceAll(".", String.raw`\.`);
  const match = new RegExp(
    String.raw`^(?:git@${escaped}:|ssh://git@${escaped}(?::\d+)?/)(.+)$`,
  ).exec(url);
  return match?.[1] ?? null;
}

export function hasSshAuthFailure(output: string): boolean {
  return SSH_AUTH_SIGNATURES.some((signature) => output.includes(signature));
}

/** Returns the provider whose SSH remote form appears in the text, or null. */
export function sshProviderOf(
  text: string,
  providers: Provider[] = configuredProviders(),
): Provider | null {
  return providers.find((p) => p.patterns.some((pattern) => pattern.test(text))) ?? null;
}

const GIT_INVOCATION = /(?:^|[;&|]\s*|\s)git(?=\s)/g;
const SEGMENT_SEPARATOR = /(?:&&|\|\||[;|\n])/;

/** Resolves the index of the subcommand in one `git` invocation, skipping git's own options. */
function subcommandIndex(args: string[]): number {
  let skipValue = false;
  for (const [index, token] of args.entries()) {
    if (skipValue) {
      skipValue = false;
      continue;
    }
    if (VALUE_OPTIONS.has(token)) {
      skipValue = true;
      continue;
    }
    if (token.startsWith("-")) {
      continue;
    }
    return index;
  }
  return -1;
}

/** Returns the indices of the positional arguments after the subcommand. */
function positionalIndices(args: string[], from: number): number[] {
  const indices: number[] = [];
  let skipValue = false;
  for (let index = from; index < args.length; index++) {
    const token = args[index] ?? "";
    if (skipValue) {
      skipValue = false;
      continue;
    }
    if (SUBCOMMAND_VALUE_OPTIONS.has(token)) {
      skipValue = true;
      continue;
    }
    if (token.startsWith("-")) {
      continue;
    }
    indices.push(index);
  }
  return indices;
}

interface Invocation {
  subcommand: string;
  /** Offset just past the `git` token. */
  start: number;
  /** Offset where the invocation's segment ends. */
  end: number;
  args: string[];
  subcommandAt: number;
}

/**
 * Locates the `git` invocation in a shell line that performs a network operation.
 * Detection and rewriting share this so a line like `git status && git push` rewrites the push.
 */
function findNetworkInvocation(command: string): Invocation | null {
  for (const match of command.matchAll(GIT_INVOCATION)) {
    const start = match.index + match[0].length;
    const [segment = ""] = command.slice(start).split(SEGMENT_SEPARATOR);
    const args = segment.trim().split(/\s+/).filter(Boolean);
    const subcommandAt = subcommandIndex(args);
    const subcommand = args[subcommandAt];
    if (subcommand !== undefined && NETWORK_SUBCOMMANDS.has(subcommand)) {
      const end = start + segment.trimEnd().length;
      return { subcommand, start, end, args, subcommandAt };
    }
  }
  return null;
}

/** Returns the git network subcommand a shell line invokes, or null. */
export function gitNetworkSubcommand(command: string): string | null {
  return findNetworkInvocation(command)?.subcommand ?? null;
}

function trackingRefspec(remote: string): string {
  return `'+refs/heads/*:refs/remotes/${remote}/*'`;
}

/** Returns the arguments that follow a remote with no refspec of its own, or null when none would match the SSH attempt. */
function defaultRefspec(subcommand: string, remote: string, repo: RepoState): string[] | null {
  switch (subcommand) {
    case "push":
      return ["HEAD"];
    case "fetch":
      return [trackingRefspec(remote)];
    case "pull":
      return repo.upstream?.remote === remote ? [repo.upstream.merge] : null;
    default:
      return [];
  }
}

/**
 * Rewrites the failing `git` invocation to name the remote by an HTTPS URL, with
 * no `-c` option, which Claude Code's worktree isolation refuses. The user's
 * configured credential helper for the host authenticates it.
 */
export function rewriteCommand(command: string, target: Provider, repo: RepoState): Retry | null {
  const invocation = findNetworkInvocation(command);
  if (!invocation) {
    return null;
  }
  const { subcommand, start, end, subcommandAt } = invocation;
  const args = [...invocation.args];

  const urlAt = args.findIndex(
    (arg, index) => index > subcommandAt && sshPath(arg, target) !== null,
  );
  let remote: string | null = null;
  let url: string;
  if (urlAt !== -1) {
    url = httpsUrl(target, sshPath(args[urlAt] ?? "", target) ?? "");
    args[urlAt] = url;
  } else {
    if (!REMOTE_SUBCOMMANDS.has(subcommand) || args.some((arg) => MULTI_REMOTE_FLAGS.has(arg))) {
      return null;
    }
    const positionals = positionalIndices(args, subcommandAt + 1);
    const [remoteAt, ...refspecs] = positionals;
    remote = remoteAt === undefined ? (repo.upstream?.remote ?? "origin") : (args[remoteAt] ?? "");
    const configured = repo.remotes[remote];
    if (configured === undefined && remoteAt === undefined) {
      return null;
    }
    const path = configured === undefined ? UNKNOWN_PATH : sshPath(configured, target);
    if (path === null) {
      return null;
    }
    url = httpsUrl(target, path);

    const rest = refspecs.length > 0 ? [] : defaultRefspec(subcommand, remote, repo);
    if (rest === null) {
      return null;
    }
    if (remoteAt === undefined) {
      args.push(url, ...rest);
    } else {
      args.splice(remoteAt, 1, url, ...rest);
    }
  }

  const kept = subcommand === "push" ? args.filter((arg) => !UPSTREAM_FLAGS.has(arg)) : args;
  return {
    command: `${command.slice(0, start)} ${kept.join(" ")}${command.slice(end)}`,
    remote,
    url,
  };
}

export function formatContext(retry: Retry, target: Provider): string {
  const lines = [
    "The SSH agent refused to sign, so this git operation could not authenticate over SSH.",
    `Retry the same operation over HTTPS, which authenticates through the credential helper configured for https://${target.host} (${target.cli}):`,
    "",
    retry.command,
    "",
    `The uppercase host keeps any url.insteadOf rule for https://${target.host}/ from sending the retry back to SSH.`,
  ];
  if (retry.url.includes(UNKNOWN_PATH)) {
    lines.push(
      `Replace ${UNKNOWN_PATH} with the path from \`git remote get-url ${retry.remote ?? "origin"}\` in the directory the command runs in.`,
    );
  }
  if (retry.remote !== null && !retry.command.includes(trackingRefspec(retry.remote))) {
    lines.push(
      `Naming the URL in place of ${retry.remote} leaves refs/remotes/${retry.remote}/* as they were, and a push records no upstream. To refresh them afterward, run:`,
      "",
      `git fetch ${retry.url} ${trackingRefspec(retry.remote)}`,
      "",
    );
  }
  lines.push(
    "Pass no -c option to git, since Claude Code's worktree isolation refuses it, and do not change the repository's configured remote URLs.",
  );
  return lines.join("\n").trimEnd();
}

const REMOTE_URL = /^remote\.(.+)\.url (.+)$/;
const BRANCH_KEY = /^branch\.(.+)\.(remote|merge) (.+)$/;

/** Parses `git config --get-regexp` output for remote URLs and the current branch's upstream. */
export function parseRepoState(config: string, branch: string): RepoState {
  const remotes: Record<string, string> = {};
  const upstream: Partial<Upstream> = {};
  for (const line of config.split("\n")) {
    const remote = REMOTE_URL.exec(line);
    if (remote?.[1] !== undefined && remote[2] !== undefined) {
      remotes[remote[1]] = remote[2];
      continue;
    }
    const key = BRANCH_KEY.exec(line);
    if (key?.[1] === branch && key[3] !== undefined) {
      if (key[2] === "remote") {
        upstream.remote = key[3];
      } else {
        upstream.merge = key[3];
      }
    }
  }
  return {
    remotes,
    upstream:
      upstream.remote !== undefined && upstream.merge !== undefined
        ? { remote: upstream.remote, merge: upstream.merge }
        : null,
  };
}

/** Reads the repo's remotes and current upstream so a bare `git pull` still resolves to a provider's SSH remote. */
export async function readRepoState(cwd: string): Promise<RepoState> {
  // Interpolated so Bun's shell escapes the pattern instead of glob-expanding it.
  const pattern = String.raw`^(remote\..*\.url|branch\..*\.(remote|merge))$`;
  const [config, branch] = await Promise.all([
    $`git config --get-regexp ${pattern}`.cwd(cwd).quiet().nothrow(),
    $`git symbolic-ref -q --short HEAD`.cwd(cwd).quiet().nothrow(),
  ]);
  return parseRepoState(
    config.exitCode === 0 ? config.text() : "",
    branch.exitCode === 0 ? branch.text().trim() : "",
  );
}

/** Reads the credential helper git would run for a host, empty when none is configured. */
export async function readCredentialHelper(host: string): Promise<string> {
  const result = await $`git config --get-urlmatch credential.helper ${`https://${host}/`}`
    .quiet()
    .nothrow();
  return result.exitCode === 0 ? result.text() : "";
}

const defaultReader: GitReader = { repo: readRepoState, credentialHelper: readCredentialHelper };

export async function processInput(
  input: PostToolUseFailureHookInput,
  reader: GitReader = defaultReader,
  setStage?: (stage: string) => void,
): Promise<SyncHookJSONOutput | null> {
  const command = BashInput.safeParse(input.tool_input).data?.command;
  if (command == null || command === "") {
    return null;
  }

  if (gitNetworkSubcommand(command) == null || gitNetworkSubcommand(command) === "") {
    setStage?.("not-network");
    return null;
  }
  // A refused commit signature also reads `agent refused operation`, and HTTPS cannot fix it.
  if (!hasSshAuthFailure(input.error) || hasSigningRefusal(input.error)) {
    setStage?.("not-ssh-auth");
    return null;
  }

  const repo = await reader.repo(input.cwd);
  const providers = configuredProviders();
  const target =
    sshProviderOf(command, providers) ??
    sshProviderOf(input.error, providers) ??
    sshProviderOf(Object.values(repo.remotes).join("\n"), providers);
  if (!target) {
    setStage?.("no-provider");
    return null;
  }

  if (!(await reader.credentialHelper(target.host)).includes(`${target.cli} auth git-credential`)) {
    setStage?.("no-credential-helper");
    return null;
  }

  const retry = rewriteCommand(command, target, repo);
  if (!retry) {
    setStage?.("no-rewrite");
    return null;
  }

  return {
    hookSpecificOutput: {
      hookEventName: "PostToolUseFailure",
      additionalContext: formatContext(retry, target),
    },
  };
}

async function main(): Promise<void> {
  let input: PostToolUseFailureHookInput;
  try {
    input = PostToolUseFailure.parse(JSON.parse(await Bun.stdin.text()));
  } catch {
    // Malformed hook input must not crash the hook. Skip this invocation.
    return;
  }

  const output = await timeHook("https-fallback", input, (setStage) =>
    processInput(input, defaultReader, setStage),
  );
  if (output) {
    process.stdout.write(`${JSON.stringify(output)}\n`);
  }
}

if (import.meta.main) {
  main().catch(console.error);
}
