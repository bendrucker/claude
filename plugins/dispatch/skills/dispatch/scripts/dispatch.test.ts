import { mkdtempSync } from "node:fs";
import { readdir, realpath } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import { afterEach, beforeAll, describe, expect, spyOn, test } from "bun:test";
import { z } from "zod";
import {
  backgroundId,
  classifyScreen,
  decodeArg,
  deriveName,
  deriveTitle,
  detachedEnv,
  describeMuxDefault,
  detectMux,
  dispatch as dispatchWith,
  DispatchError,
  encodeArg,
  execSession as execSessionWith,
  fetchArgs,
  formatRecord,
  mergeSettings,
  probeWorktreeAdmin,
  readBackgroundStatus,
  readProgramStatus,
  readSender,
  remoteCommand,
  sandboxRefusal,
  settingsKeys,
  settingsPatch,
  spawnRunner,
  taskSummary,
  withSender,
} from "./dispatch";
import type {
  CommandResult,
  DispatchOptions,
  Mux,
  Pause,
  Probe,
  ReportedStatus,
  RunOptions,
  Runner,
  Sender,
  Settings,
  Start,
  Status,
} from "./dispatch";
import { appendDispatch, ledgerPath, resolveStateDir } from "./ledger";
import { resolveRexSession } from "./sessions";
import type { ResolveSession } from "./sessions";

const ok = (stdout: string): CommandResult => ({ code: 0, stdout, stderr: "" });
const fail = (stderr: string, code = 1): CommandResult => ({ code, stdout: "", stderr });

const PATH = "/tmp/worktrees/demo/fix-thing";

// What wt switch --format=json prints for each way it can check a branch out.
const SWITCH_ACTIONS = {
  "new-branch": { action: "created", created_branch: true, base_branch: "origin/main" },
  "existing-branch": { action: "created", created_branch: false, from_remote: "origin/fix-thing" },
  "existing-worktree": { action: "existing" },
} as const;

const switched = (
  path = PATH,
  checkout: keyof typeof SWITCH_ACTIONS = "new-branch",
  branch = "fix-thing",
) => ok(JSON.stringify({ branch, path, ...SWITCH_ACTIONS[checkout] }));

const GIT_COMMON = ok("worktree /repo\nHEAD abc123\nbranch refs/heads/main\n\n");
const REMOTE_LIST = ok("origin\nupstream\n");
const REMOTE_URL = ok("git@github.com:owner/repo.git\n");
const BASE_OK = ok("abc123\n");
// for-each-ref finding no branch by that name, so dispatch creates it.
const NO_BRANCH = ok("refs/heads/fix-thing/nested\n");
// The local check, then the URL of the remote the base names, its fetch, and
// the check that includes the remotes.
const PREPARE = [GIT_COMMON, REMOTE_LIST, NO_BRANCH, REMOTE_URL, ok(""), NO_BRANCH, BASE_OK];

const REX_CREATED = ok(JSON.stringify({ block_ids: ["block:new"], window_id: "window:new" }));
const reported = (state: string, extra: Record<string, string> = {}) =>
  ok(
    JSON.stringify({
      records: [
        { state, app: "claude-code", effective_app: "claude-code", ...extra, owner: { pid: 1 } },
      ],
    }),
  );
const REPORTED_WORKING = reported("working");
const NO_REPORT = ok(JSON.stringify({ records: [] }));
const screen = (...lines: string[]) => ok(`${["╭─ Claude Code", ...lines].join("\n")}\n`);
const WORKING_SCREEN = screen("✻ Thinking… (3s · esc to interrupt)", "❯ ");
const IDLE_SCREEN = screen("❯ ", "  ⏵⏵ auto mode on");
const TRUST_SCREEN = screen("Do you trust the files in this folder?", "❯ 1. Yes, proceed");
// What the probe dispatch showed after a two-second first turn.
const FINISHED_SCREEN = screen(
  "❯ Reply to any SendMessage with 'probe ok' and do nothing else.",
  "",
  "⏺ Ready.",
  "",
  "✻ Cogitated for 2s · done 8:00 PM",
  "",
  "────────────────",
  "❯ ",
  "────────────────",
  "  ⏵⏵ auto mode on (shift+tab to cycle)",
);
// A fresh session whose input box shows a placeholder and no reply.
const FRESH_SCREEN = screen(
  "│ Welcome to Claude Code │",
  "",
  "────────────────",
  '❯ Try "fix lint errors"',
  "────────────────",
  "  ⏵⏵ auto mode on (shift+tab to cycle)",
);

function fakeRunner(responses: readonly CommandResult[]): {
  run: Runner;
  calls: string[][];
  options: (RunOptions | undefined)[];
} {
  const calls: string[][] = [];
  const options: (RunOptions | undefined)[] = [];
  let index = 0;
  const run: Runner = (argv, runOptions) => {
    calls.push([...argv]);
    options.push(runOptions);
    const response = responses[index];
    if (response == null) {
      throw new Error(`unscripted call ${index + 1}: ${argv.join(" ")}`);
    }
    index += 1;
    return Promise.resolve(response);
  };
  return { run, calls, options };
}

const instant: Pause = () => Promise.resolve();

const writable: Probe = () => Promise.resolve(null);

const asGiven = (spec: string) => Promise.resolve(spec);

const knownSession: ResolveSession = (_run, _server, session) =>
  Promise.resolve({ id: session, label: session, created: false });

const dispatch = (options: DispatchOptions, run?: Runner, pause?: Pause) =>
  dispatchWith(options, run, pause, writable, asGiven, knownSession);

const execSession = (
  options: Parameters<typeof execSessionWith>[0],
  run?: Runner,
  pause?: Pause,
  start?: Start,
) => execSessionWith(options, run, pause, start, writable, asGiven);

function recordedPause(): { pause: Pause; pauses: number[] } {
  const pauses: number[] = [];
  const pause: Pause = (ms) => {
    pauses.push(ms);
    return Promise.resolve();
  };
  return { pause, pauses };
}

async function failureOf(attempt: Promise<unknown>): Promise<DispatchError> {
  try {
    await attempt;
  } catch (error) {
    if (error instanceof DispatchError) {
      return error;
    }
    throw error;
  }
  throw new Error("expected the dispatch to fail");
}

const SESSION = "00000000-0000-4000-8000-000000000001";
beforeAll(() => {
  spyOn(crypto, "randomUUID").mockReturnValue(SESSION);
});

function makeOptions(overrides: Partial<DispatchOptions> = {}): DispatchOptions {
  return {
    agent: "claude",
    repo: "/repo",
    branch: "fix-thing",
    prompt: "do the thing",
    base: "origin/main",
    timeout: 3000,
    mux: "rex",
    rexSession: "session:s1",
    rexBlock: "block:here",
    ...overrides,
  };
}

const rexPath = (path = PATH) => [...PREPARE, switched(path)];

const WT_SWITCH = [
  "wt",
  "-C",
  "/repo",
  "switch",
  "--create",
  "fix-thing",
  "--base",
  "origin/main",
  "--no-cd",
  "--yes",
  "--format=json",
];

// What git prints when a sibling worktree holds .git/config.lock.
const LOCK_MESSAGE = "error: could not lock config file .git/config: File exists";
const CONFIG_LOCKED = fail(`${LOCK_MESSAGE}\n`, 255);

describe("fetchArgs", () => {
  test.each([
    [
      "git@github.com:owner/repo.git",
      ["https://github.com/owner/repo.git", "+refs/heads/*:refs/remotes/origin/*"],
    ],
    [
      "git@github.com:owner/repo",
      ["https://github.com/owner/repo.git", "+refs/heads/*:refs/remotes/origin/*"],
    ],
    [
      "ssh://git@github.com/owner/repo.git\n",
      ["https://github.com/owner/repo.git", "+refs/heads/*:refs/remotes/origin/*"],
    ],
    ["https://github.com/owner/repo.git", ["origin"]],
    ["git@gitlab.com:owner/repo.git", ["origin"]],
  ])("fetches %j with %j", (url, expected) => {
    expect(fetchArgs("origin", url)).toEqual(expected);
  });
});

describe("deriveName", () => {
  test.each([
    ["fix-thing", "fix-thing"],
    ["Feature/Add Widget", "feature-add-widget"],
    ["fix_thing.v2", "fix_thing-v2"],
    ["--leading--dashes", "leading-dashes"],
    ["123", "agent"],
    ["a".repeat(40), "a".repeat(32)],
  ])("%s -> %s", (branch, expected) => {
    const name = deriveName(branch);
    expect(name).toBe(expected);
    expect(name).toMatch(/^[a-z][a-z0-9_-]{0,31}$/);
  });
});

describe("deriveTitle", () => {
  test.each([
    ["fix-thing", "Fix Thing"],
    ["cap_reconnect-backoff", "Cap Reconnect Backoff"],
    ["ben/fix-thing", "Fix Thing"],
    ["feat/api/rate-limit", "Api Rate Limit"],
    ["pr:42", "PR 42"],
    ["mr:7", "MR 7"],
    ["https://github.com/owner/repo/pull/12", "PR 12"],
    ["https://gitlab.com/group/project/-/merge_requests/7", "MR 7"],
    ["---", "---"],
  ])("%s -> %s", (branch, expected) => {
    expect(deriveTitle(branch)).toBe(expected);
  });
});

describe("taskSummary", () => {
  test.each([
    ["one line", "one line"],
    ["  padded  \nsecond", "padded"],
    ["\n\n\nafter blanks\nmore", "after blanks"],
    ["x".repeat(200), "x".repeat(120)],
    ["# Fix the parser\nbody", "Fix the parser"],
    ["---\n## Task\n", "Task"],
    ["- do the thing", "do the thing"],
    ["> quoted ask", "quoted ask"],
    ["", ""],
  ])("%p", (prompt, expected) => {
    expect(taskSummary(prompt)).toBe(expected);
  });
});

describe("readSender", () => {
  const config = mkdtempSync(join(tmpdir(), "dispatch-sender-"));

  beforeAll(async () => {
    await Bun.write(join(config, "sessions", "100.json"), JSON.stringify({ name: "caller" }));
    await Bun.write(join(config, "sessions", "200.json"), "{}");
  });

  const whoami = (tailscale: unknown) => ok(JSON.stringify({ tailscale }));
  const running = whoami({ state: "running", dns_name: "rex-a.example.ts.net" });

  test.each<{
    name: string;
    env: Record<string, string>;
    whoami?: CommandResult;
    expected: Sender | null;
  }>([
    {
      name: "a Rex session on the tailnet",
      env: { CLAUDE_PID: "100", REX_BLOCK: "block:1" },
      whoami: running,
      expected: {
        name: "caller",
        mux: { kind: "rex", id: "block:1", machine: "rex-a.example.ts.net" },
      },
    },
    {
      name: "a Rex session with Tailscale stopped",
      env: { CLAUDE_PID: "100", REX_BLOCK: "block:1" },
      whoami: whoami({ state: "stopped" }),
      expected: { name: "caller", mux: { kind: "rex", id: "block:1", machine: null } },
    },
    {
      name: "a Rex session whose whoami fails",
      env: { CLAUDE_PID: "100", REX_BLOCK: "block:1" },
      whoami: fail("no server"),
      expected: { name: "caller", mux: { kind: "rex", id: "block:1", machine: null } },
    },
    {
      name: "no multiplexer",
      env: { CLAUDE_PID: "100" },
      expected: { name: "caller", mux: null },
    },
    { name: "no CLAUDE_PID", env: { REX_BLOCK: "block:1" }, expected: null },
    { name: "an unregistered pid", env: { CLAUDE_PID: "300" }, expected: null },
    { name: "an entry without a name", env: { CLAUDE_PID: "200" }, expected: null },
    { name: "a pid that is a path", env: { CLAUDE_PID: "../100" }, expected: null },
  ])("$name", async ({ env, whoami: result = running, expected }) => {
    const run: Runner = () => Promise.resolve(result);
    expect(await readSender({ ...env, CLAUDE_CONFIG_DIR: config }, run)).toEqual(expected);
  });
});

describe("withSender", () => {
  test.each<{ name: string; sender: Sender | null }>([
    {
      name: "a Rex block on the tailnet",
      sender: {
        name: "caller",
        mux: { kind: "rex", id: "block:1", machine: "rex-a.example.ts.net" },
      },
    },
    {
      name: "a Rex block with no address",
      sender: { name: "caller", mux: { kind: "rex", id: "block:1", machine: null } },
    },
    { name: "no multiplexer", sender: { name: "caller", mux: null } },
    { name: "no sender", sender: null },
  ])("$name", ({ sender }) => {
    expect(withSender("do the thing\n", sender, false)).toMatchSnapshot();
  });

  test("asks the session to close once its PR is open", () => {
    const sender: Sender = { name: "caller", mux: null };
    expect(withSender("do the thing\n", sender, true)).toEndWith(
      "to `caller`.\n\nOnce the PR is open, run `dispatch:close`.\n",
    );
    expect(withSender("do the thing\n", null, true)).toBe(
      "do the thing\n\n---\n\nOnce the PR is open, run `dispatch:close`.\n",
    );
  });
});

describe("detectMux", () => {
  test.each<{ name: string; env: Record<string, string>; expected: Mux | RegExp }>([
    { name: "a Rex block", env: { REX_BLOCK: "block:1" }, expected: "rex" },
    {
      name: "an empty REX_BLOCK",
      env: { REX_BLOCK: "" },
      expected: /no multiplexer hosts this session; pass --mux rex or --mux bg/,
    },
    { name: "neither", env: {}, expected: /no multiplexer hosts this session/ },
  ])("$name", ({ env, expected }) => {
    if (typeof expected === "string") {
      expect(detectMux(env)).toBe(expected);
    } else {
      expect(() => detectMux(env)).toThrow(expected);
    }
  });
});

describe("describeMuxDefault", () => {
  test.each<{ name: string; env: Record<string, string>; expected: string }>([
    {
      name: "a Rex block",
      env: { REX_BLOCK: "block:1" },
      expected: "defaults to rex, the multiplexer hosting this session",
    },
    {
      name: "neither",
      env: {},
      expected: "no multiplexer hosts this session; pass --mux rex or --mux bg",
    },
  ])("$name", ({ env, expected }) => {
    expect(describeMuxDefault(env)).toBe(expected);
  });
});

describe("backgroundId", () => {
  test.each<{ name: string; stdout: string; expected: string | null }>([
    { name: "a bare id", stdout: "a1b2c3\n", expected: "a1b2c3" },
    {
      name: "an id inside an attach hint",
      stdout: "Started fix-thing in the background.\nAttach with: claude attach a1b2c3\n",
      expected: "a1b2c3",
    },
    { name: "prose with no hint", stdout: "Started in the background\n", expected: null },
    { name: "nothing", stdout: "", expected: null },
  ])("$name -> $expected", ({ stdout, expected }) => {
    expect(backgroundId(stdout)).toBe(expected);
  });
});

describe("detachedEnv", () => {
  test("unsets the launching session's variables and keeps the rest", () => {
    expect(
      detachedEnv({
        CLAUDECODE: "1",
        CLAUDE_CODE_SESSION_ID: "s",
        CLAUDE_CODE_MESSAGING_SOCKET: "/tmp/sock",
        CLAUDE_PLUGIN_DATA: "/data",
        CLAUDE_CODE_OAUTH_TOKEN: "t",
        CLAUDECODE_EXTRA: "x",
        PATH: "/bin",
      }),
    ).toEqual({
      CLAUDECODE: undefined,
      CLAUDE_CODE_SESSION_ID: undefined,
      CLAUDE_CODE_MESSAGING_SOCKET: undefined,
      CLAUDE_PLUGIN_DATA: undefined,
    });
  });
});

describe("classifyScreen", () => {
  test.each<{ name: string; screen: string; expected: Status }>([
    { name: "a spinner", screen: WORKING_SCREEN.stdout, expected: "working" },
    { name: "the trust dialog", screen: TRUST_SCREEN.stdout, expected: "blocked" },
    {
      name: "a permission prompt",
      screen: screen("Bash command", "Do you want to proceed?", "❯ 1. Yes").stdout,
      expected: "blocked",
    },
    { name: "an idle prompt", screen: IDLE_SCREEN.stdout, expected: "unknown" },
    {
      name: "a spinner without the interrupt hint",
      screen: screen("✽ Newspapering… (32s · ↓ 1.2k tokens · still thinking)", "❯ ").stdout,
      expected: "working",
    },
    {
      name: "a minute-long spinner",
      screen: screen("✶ Pondering… (1m 4s · ↑ 300 tokens)", "❯ ").stdout,
      expected: "working",
    },
    {
      name: "a tool line that only ends in an ellipsis",
      screen: screen("⏺ Reading… (src/main.ts)", "❯ ").stdout,
      expected: "unknown",
    },
    {
      name: "a failed --exec held open",
      screen: "dispatch failed: base names no commit\n",
      expected: "failed",
    },
    { name: "a finished first turn", screen: FINISHED_SCREEN.stdout, expected: "working" },
    {
      name: "a reply with no timing line",
      screen: screen("❯ do the thing", "⏺ Done.", "❯ ").stdout,
      expected: "working",
    },
    {
      name: "a timing line alone",
      screen: screen("✻ Worked for 12s · done 9:14 AM", "❯ ").stdout,
      expected: "working",
    },
    {
      name: "a fresh session with a placeholder",
      screen: FRESH_SCREEN.stdout,
      expected: "unknown",
    },
    {
      name: "a reply before any prompt",
      screen: screen("⏺ SessionStart hook ran", "❯ ").stdout,
      expected: "unknown",
    },
    {
      name: "a spinner scrolled off the bottom",
      screen: ["esc to interrupt", ...Array.from({ length: 30 }, () => "output"), "❯ "].join("\n"),
      expected: "unknown",
    },
    { name: "an empty screen", screen: "", expected: "unknown" },
  ])("$name -> $expected", ({ screen: text, expected }) => {
    expect(classifyScreen(text)).toBe(expected);
  });
});

describe("readProgramStatus", () => {
  const claudeRecord = (entry: Record<string, string>) => ({
    app: "claude-code",
    effective_app: "claude-code",
    ...entry,
  });
  const records = (...entries: Record<string, string>[]) =>
    JSON.stringify({ records: entries.map(claudeRecord) });

  test.each<{ name: string; stdout: string; expected: ReportedStatus | null }>([
    { name: "working", stdout: records({ state: "working" }), expected: { status: "working" } },
    { name: "done", stdout: records({ state: "done" }), expected: { status: "working" } },
    { name: "error", stdout: records({ state: "error" }), expected: { status: "failed" } },
    { name: "idle", stdout: records({ state: "idle" }), expected: { status: "unknown" } },
    { name: "clear", stdout: records({ state: "clear" }), expected: { status: "unknown" } },
    {
      name: "blocked with its kind and message",
      stdout: records({ state: "blocked", kind: "question", msg: "Which branch?" }),
      expected: { status: "blocked", kind: "question", message: "Which branch?" },
    },
    {
      name: "blocked alone",
      stdout: records({ state: "blocked" }),
      expected: { status: "blocked" },
    },
    {
      name: "the session's record over a task's",
      stdout: records({ id: "t1", state: "blocked" }, { state: "working" }),
      expected: { status: "working" },
    },
    {
      name: "a task's record when the session has none",
      stdout: records({ id: "t1", state: "working" }),
      expected: { status: "working" },
    },
    {
      name: "only another program's record",
      stdout: JSON.stringify({ records: [{ state: "working", effective_app: "vim" }] }),
      expected: null,
    },
    { name: "no records", stdout: JSON.stringify({ records: [] }), expected: null },
    { name: "something that is not JSON", stdout: "unknown method", expected: null },
  ])("reads $name", ({ stdout, expected }) => {
    expect(readProgramStatus(stdout)).toEqual(expected);
  });
});

describe("readBackgroundStatus", () => {
  const agents = (entry: Record<string, string>) =>
    JSON.stringify([
      { id: "other", name: "other", kind: "background", state: "working", status: "busy" },
      { id: "a1b2c3", name: "fix-thing", kind: "background", ...entry },
    ]);

  test.each<{ name: string; stdout: string; expected: ReportedStatus | null }>([
    {
      name: "working",
      stdout: agents({ state: "working", status: "busy" }),
      expected: { status: "working" },
    },
    {
      name: "done",
      stdout: agents({ state: "done", status: "idle" }),
      expected: { status: "working" },
    },
    { name: "failed", stdout: agents({ state: "failed" }), expected: { status: "failed" } },
    { name: "stopped", stdout: agents({ state: "stopped" }), expected: { status: "failed" } },
    {
      name: "a permission prompt",
      stdout: agents({ state: "blocked", status: "waiting", waitingFor: "permission prompt" }),
      expected: { status: "blocked", kind: "permission", message: "permission prompt" },
    },
    {
      name: "a sandbox request",
      stdout: agents({ state: "blocked", status: "waiting", waitingFor: "sandbox request" }),
      expected: { status: "blocked", kind: "permission", message: "sandbox request" },
    },
    {
      name: "a question",
      stdout: agents({ state: "blocked", status: "waiting", waitingFor: "input needed" }),
      expected: { status: "blocked", kind: "question", message: "input needed" },
    },
    {
      name: "an open dialog, which has no kind",
      stdout: agents({ status: "waiting", waitingFor: "dialog open" }),
      expected: { status: "blocked", message: "dialog open" },
    },
    {
      name: "an idle entry with no state",
      stdout: agents({ status: "idle" }),
      expected: { status: "unknown" },
    },
    { name: "an empty listing, as under the sandbox", stdout: "[]", expected: null },
    { name: "something that is not JSON", stdout: "error", expected: null },
  ])("reads $name", ({ stdout, expected }) => {
    expect(readBackgroundStatus(stdout, "a1b2c3", "fix-thing")).toEqual(expected);
  });

  test("matches by name when there is no id", () => {
    const stdout = JSON.stringify([{ name: "fix-thing", state: "working" }]);
    expect(readBackgroundStatus(stdout, null, "fix-thing")).toEqual({ status: "working" });
  });
});

describe("mergeSettings", () => {
  test.each<{ name: string; base: Settings; patch: Settings; expected: Settings }>([
    {
      name: "keeps existing keys",
      base: { model: "opus", permissions: { deny: ["Bash(rm:*)"] } },
      patch: { permissions: { allow: ["Bash(bun test:*)"] } },
      expected: {
        model: "opus",
        permissions: { deny: ["Bash(rm:*)"], allow: ["Bash(bun test:*)"] },
      },
    },
    {
      name: "appends array entries without duplicates",
      base: { permissions: { allow: ["Read", "Bash(ls:*)"] } },
      patch: { permissions: { allow: ["Bash(ls:*)", "Edit", "Edit"] } },
      expected: { permissions: { allow: ["Read", "Bash(ls:*)", "Edit"] } },
    },
    {
      name: "merges nested objects",
      base: { sandbox: { enabled: true, filesystem: { allowWrite: ["~/a"] } } },
      patch: { sandbox: { filesystem: { allowWrite: ["~/a", "~/b"] } } },
      expected: { sandbox: { enabled: true, filesystem: { allowWrite: ["~/a", "~/b"] } } },
    },
    {
      name: "lets the patch set a scalar",
      base: { model: "opus" },
      patch: { model: "sonnet" },
      expected: { model: "sonnet" },
    },
  ])("$name", ({ base, patch, expected }) => {
    expect(mergeSettings(base, patch)).toEqual(expected);
  });

  test("names the leaf keys a patch writes", () => {
    expect(
      settingsKeys(
        mergeSettings({ env: { FOO: "1" } }, settingsPatch(["Read"], ["~/.cache/dispatch-probe"])),
      ),
    ).toEqual(["env.FOO", "permissions.allow", "sandbox.filesystem.allowWrite"]);
    expect(settingsKeys(settingsPatch([], []))).toEqual([]);
  });
});

describe("validation", () => {
  test.each<{ name: string; bad: DispatchOptions }>([
    { name: "a branch with a semicolon", bad: makeOptions({ branch: "fix; rm -rf /" }) },
    { name: "a branch with a substitution", bad: makeOptions({ branch: "fix $(whoami)" }) },
    { name: "a branch that is a flag", bad: makeOptions({ branch: "-x" }) },
    { name: "an uppercase name", bad: makeOptions({ name: "Reviewer" }) },
    { name: "a name with a space", bad: makeOptions({ name: "rm -rf" }) },
    { name: "an oversized prompt", bad: makeOptions({ prompt: "x".repeat(200_000) }) },
    { name: "a base that is a flag", bad: makeOptions({ base: "-unstable" }) },
    { name: "a blank base", bad: makeOptions({ base: "  " }) },
    { name: "a blank title", bad: makeOptions({ title: " " }) },
    { name: "a two-line title", bad: makeOptions({ title: "Fix\nThing" }) },
    { name: "an overlong title", bad: makeOptions({ title: "x".repeat(61) }) },
    { name: "a split without REX_BLOCK", bad: makeOptions({ split: true, rexBlock: "" }) },
    { name: "a Rex tab without a session", bad: makeOptions({ rexSession: undefined }) },
    { name: "a split under bg", bad: makeOptions({ mux: "bg", split: true }) },
    {
      name: "a host under bg",
      bad: makeOptions({ mux: "bg", host: "studio", rexSession: "work" }),
    },
    { name: "a host with a split", bad: makeOptions({ host: "studio", split: true }) },
    { name: "a host without a session", bad: makeOptions({ host: "studio", rexSession: "" }) },
    {
      name: "a prompt that fits locally but not encoded for a host",
      bad: makeOptions({ host: "studio", prompt: "x".repeat(100_000) }),
    },
    {
      name: "settings too large to send to a host",
      bad: makeOptions({ host: "studio", settings: { env: { BIG: "x".repeat(100_000) } } }),
    },
  ])("rejects $name before spawning", async ({ bad }) => {
    const { run, calls } = fakeRunner([]);
    await failureOf(dispatch(bad, run, instant));
    expect(calls).toEqual([]);
  });
});

describe("dispatch under rex", () => {
  test("creates the worktree with wt and opens a tab running claude", async () => {
    const { run, calls } = fakeRunner([...rexPath(), REX_CREATED, REPORTED_WORKING]);
    const { record, root } = await dispatch(makeOptions(), run, instant);

    expect(calls).toEqual([
      ["git", "-C", "/repo", "worktree", "list", "--porcelain"],
      ["git", "-C", "/repo", "remote"],
      [
        "git",
        "-C",
        "/repo",
        "for-each-ref",
        "--format=%(refname)",
        "refs/heads/fix-thing",
        "refs/remotes/*/fix-thing",
      ],
      ["git", "-C", "/repo", "remote", "get-url", "origin"],
      [
        "git",
        "-C",
        "/repo",
        "fetch",
        "https://github.com/owner/repo.git",
        "+refs/heads/*:refs/remotes/origin/*",
      ],
      [
        "git",
        "-C",
        "/repo",
        "for-each-ref",
        "--format=%(refname)",
        "refs/heads/fix-thing",
        "refs/remotes/*/fix-thing",
      ],
      ["git", "-C", "/repo", "rev-parse", "--verify", "--quiet", "origin/main"],
      WT_SWITCH,
      [
        "rex",
        "window",
        "new",
        "-s",
        "session:s1",
        "Fix Thing",
        "-c",
        PATH,
        "--focus=false",
        "--json",
        "--",
        "claude",
        "--name",
        "fix-thing",
        "--session-id",
        SESSION,
        "--",
        "do the thing",
      ],
      ["rex", "block", "call", "-b", "block:new", "program_status", "{}"],
    ]);

    const mutating = new Set(["pull", "merge", "checkout", "reset", "rebase"]);
    for (const call of calls.filter((argv) => argv[0] === "git")) {
      expect(call.some((arg) => mutating.has(arg))).toBe(false);
    }

    expect(root).toBe("/repo");
    expect(formatRecord(record)).toMatchInlineSnapshot(
      `"{"agent":"claude","mux":"rex","target":"block:new","host":null,"name":"fix-thing","title":"Fix Thing","place":"tab","path":"/tmp/worktrees/demo/fix-thing","branch":"fix-thing","session":"00000000-0000-4000-8000-000000000001","status":"working","settings":[],"checkout":"new-branch","rexSession":{"id":"session:s1","label":"session:s1","created":false},"key":"claude:00000000-0000-4000-8000-000000000001"}"`,
    );
  });

  test("labels the tab with the title passed in", async () => {
    const { run, calls } = fakeRunner([...rexPath(), REX_CREATED, REPORTED_WORKING]);
    const { record } = await dispatch(makeOptions({ title: "Cap Backoff" }), run, instant);
    expect(calls.find((argv) => argv[0] === "rex")?.[5]).toBe("Cap Backoff");
    expect(record).toMatchObject({ name: "fix-thing", title: "Cap Backoff", place: "tab" });
  });

  const sized = (columns: number) => ok(JSON.stringify({ columns, rows: 50 }));
  test.each<{ name: string; size: CommandResult; direction: string }>([
    { name: "a wide block", size: sized(160), direction: "right" },
    { name: "a narrow block", size: sized(159), direction: "below" },
    { name: "a block whose size fails", size: fail("unknown method"), direction: "right" },
  ])("splits $name to the $direction", async ({ size, direction }) => {
    const { run, calls } = fakeRunner([...rexPath(), size, REX_CREATED, REPORTED_WORKING]);
    const { record } = await dispatch(makeOptions({ split: true, name: "custom" }), run, instant);
    const rex = calls.filter((argv) => argv[0] === "rex");
    expect(rex[0]).toEqual(["rex", "block", "call", "-b", "block:here", "size"]);
    expect(rex[1]).toEqual([
      "rex",
      "split",
      "-b",
      "block:here",
      `--split=${direction}`,
      "-c",
      PATH,
      "--label",
      "Fix Thing",
      "--focus=false",
      "--json",
      "--",
      "claude",
      "--name",
      "custom",
      "--session-id",
      SESSION,
      "--",
      "do the thing",
    ]);
    expect(record.place).toBe("pane");
  });

  const unreported = (shown: CommandResult) => [NO_REPORT, shown];
  test.each<{ name: string; polls: CommandResult[][]; status: Status }>([
    {
      name: "reports working after idle",
      polls: [[reported("idle")], [REPORTED_WORKING]],
      status: "working",
    },
    { name: "reports its first turn done", polls: [[reported("done")]], status: "working" },
    { name: "reports an error", polls: [[reported("error")]], status: "failed" },
    {
      name: "reports idle until the timeout",
      polls: [[reported("idle")], [reported("clear")], [reported("idle")]],
      status: "unknown",
    },
    {
      name: "shows the trust dialog before reporting",
      polls: [unreported(IDLE_SCREEN), unreported(TRUST_SCREEN)],
      status: "blocked",
    },
    {
      name: "shows a spinner but reports nothing until the timeout",
      polls: [unreported(WORKING_SCREEN), unreported(WORKING_SCREEN), unreported(WORKING_SCREEN)],
      status: "working",
    },
    {
      name: "reports nothing and stays fresh",
      polls: [unreported(FRESH_SCREEN), unreported(FRESH_SCREEN), unreported(FRESH_SCREEN)],
      status: "unknown",
    },
    {
      name: "runs under a Rex without program status",
      polls: [
        [fail("unknown method"), FINISHED_SCREEN],
        [fail("unknown method"), FINISHED_SCREEN],
        [fail("unknown method"), FINISHED_SCREEN],
      ],
      status: "working",
    },
  ])("polls until the session $name", async ({ polls, status }) => {
    const { pause, pauses } = recordedPause();
    const { run } = fakeRunner([...rexPath(), REX_CREATED, ...polls.flat()]);
    const { record } = await dispatch(makeOptions(), run, pause);
    expect(record.status).toBe(status);
    expect(pauses).toEqual(Array.from({ length: polls.length - 1 }, () => 1000));
  });

  test("records what a blocked session reports", async () => {
    const blocked = reported("blocked", { kind: "permission", msg: "Allow Bash(rm -rf tmp)?" });
    const { run } = fakeRunner([...rexPath(), REX_CREATED, blocked]);
    const { record } = await dispatch(makeOptions(), run, instant);
    expect(record).toMatchObject({
      status: "blocked",
      blockedKind: "permission",
      blockedMessage: "Allow Bash(rm -rf tmp)?",
    });
  });

  test("fails with the worktree recorded when rex refuses the tab", async () => {
    const { run } = fakeRunner([...rexPath(), fail("rex: no such session\n")]);
    const failure = await failureOf(dispatch(makeOptions(), run, instant));
    expect(failure.message).toBe("rex: no such session\n");
    expect(failure.partial).toMatchObject({ path: PATH, target: null, mux: "rex" });
    expect(failure.root).toBe("/repo");
  });

  test("rejects a rex payload with no block", async () => {
    const { run } = fakeRunner([...rexPath(), ok(JSON.stringify({ block_ids: [] }))]);
    const failure = await failureOf(dispatch(makeOptions(), run, instant));
    expect(failure.message).toMatch(/rex window new returned an unexpected shape/);
  });
});

describe("dispatch with --agent codex", () => {
  const codexWorking = ok(
    JSON.stringify({ records: [{ state: "working", effective_app: "codex", owner: { pid: 1 } }] }),
  );

  test("opens a tab running codex, read through its own program status", async () => {
    const { run, calls } = fakeRunner([...rexPath(), REX_CREATED, codexWorking]);
    const { record } = await dispatch(makeOptions({ agent: "codex" }), run, instant);
    expect(calls.find((argv) => argv[0] === "rex")?.slice(-4)).toEqual([
      "--",
      "codex",
      "--",
      "do the thing",
    ]);
    expect(record).toMatchObject({ agent: "codex", session: null, status: "working" });
    expect(JSON.parse(formatRecord(record))).toMatchObject({ key: "codex:fix-thing" });
  });

  test("ignores a Claude Code report in the same block", async () => {
    const { run } = fakeRunner([...rexPath(), REX_CREATED, REPORTED_WORKING, FRESH_SCREEN]);
    const { record } = await dispatch(makeOptions({ agent: "codex", timeout: 1000 }), run, instant);
    expect(record.status).toBe("unknown");
  });

  test.each<{ name: string; options: Partial<DispatchOptions>; message: RegExp }>([
    { name: "a background session", options: { mux: "bg" }, message: /not --mux bg/ },
    { name: "another host", options: { host: "studio" }, message: /--host needs --agent claude/ },
    {
      name: "Claude Code settings",
      options: { settings: { permissions: { allow: ["Bash(ls:*)"] } } },
      message: /does not read/,
    },
  ])("refuses $name", async ({ options, message }) => {
    const { run, calls } = fakeRunner([]);
    const failure = await failureOf(
      dispatch(makeOptions({ agent: "codex", ...options }), run, instant),
    );
    expect(failure.message).toMatch(message);
    expect(calls).toEqual([]);
  });
});

describe("dispatch under bg", () => {
  const bgOptions = (overrides: Partial<DispatchOptions> = {}) =>
    makeOptions({ mux: "bg", rexSession: undefined, rexBlock: undefined, ...overrides });
  const listing = (entry: Record<string, string>) =>
    ok(JSON.stringify([{ id: "a1b2c3", name: "fix-thing", kind: "background", ...entry }]));
  const AGENTS = ["claude", "agents", "--json", "--all", "--cwd", PATH];

  test("runs claude --bg in the worktree with this session's variables unset", async () => {
    const { run, calls, options } = fakeRunner([
      ...rexPath(),
      ok("a1b2c3\n"),
      ok("[]"),
      listing({ state: "working", status: "busy" }),
    ]);
    const { record } = await dispatch(bgOptions(), run, instant);

    expect(calls.slice(-3)).toEqual([
      ["claude", "--bg", "--name", "fix-thing", "--", "do the thing"],
      AGENTS,
      AGENTS,
    ]);
    expect(options.at(-3)).toEqual({ cwd: PATH, env: detachedEnv(process.env) });
    expect(formatRecord(record)).toMatchInlineSnapshot(
      `"{"agent":"claude","mux":"bg","target":"a1b2c3","host":null,"name":"fix-thing","title":"Fix Thing","place":"bg","path":"/tmp/worktrees/demo/fix-thing","branch":"fix-thing","session":null,"status":"working","settings":[],"checkout":"new-branch","key":"claude:a1b2c3"}"`,
    );
  });

  test("records what a blocked session waits for", async () => {
    const { run } = fakeRunner([
      ...rexPath(),
      ok("a1b2c3\n"),
      listing({ state: "blocked", status: "waiting", waitingFor: "permission prompt" }),
    ]);
    const { record } = await dispatch(bgOptions(), run, instant);
    expect(record).toMatchObject({
      status: "blocked",
      blockedKind: "permission",
      blockedMessage: "permission prompt",
    });
  });

  test.each<{ name: string; logs: CommandResult; status: Status }>([
    { name: "a finished first turn", logs: FINISHED_SCREEN, status: "working" },
    { name: "a fresh session", logs: FRESH_SCREEN, status: "unknown" },
  ])("falls back to $name in claude logs as $status", async ({ logs, status }) => {
    const empty = ok("[]");
    const { run, calls } = fakeRunner([...rexPath(), ok("a1b2c3\n"), empty, empty, empty, logs]);
    const { record } = await dispatch(bgOptions(), run, instant);
    expect(record.status).toBe(status);
    expect(calls.at(-1)).toEqual(["claude", "logs", "a1b2c3"]);
  });

  test("reads logs by name when the id cannot be parsed", async () => {
    const failed = fail("error");
    const { run, calls } = fakeRunner([
      ...rexPath(),
      ok("Started.\nMore prose.\n"),
      failed,
      failed,
      failed,
      WORKING_SCREEN,
    ]);
    const { record } = await dispatch(bgOptions(), run, instant);
    expect(record.target).toBeNull();
    expect(calls.at(-1)).toEqual(["claude", "logs", "fix-thing"]);
  });

  test("fails with the worktree recorded when claude --bg fails", async () => {
    const { run } = fakeRunner([...rexPath(), fail("claude: not logged in\n")]);
    const failure = await failureOf(dispatch(bgOptions(), run, instant));
    expect(failure.message).toBe("claude: not logged in\n");
    expect(failure.partial).toMatchObject({ mux: "bg", path: PATH, target: null });
  });

  test("names the sandbox when it denies the jobs directory", async () => {
    const denied = "Error: EPERM: operation not permitted, mkdir '/Users/me/.claude/jobs/a1b2c3'\n";
    const { run } = fakeRunner([...rexPath(), fail(denied)]);
    const failure = await failureOf(dispatch(bgOptions(), run, instant));
    expect(failure.message).toMatch(
      /^claude --bg cannot write ~\/\.claude\/jobs under the sandbox\. Run dispatch-agent as the whole Bash command/,
    );
    expect(failure.message).toEndWith(`\n${denied}`);
  });
});

describe("dispatch under rex from outside", () => {
  test("opens the tab in the session passed in", async () => {
    const { run, calls } = fakeRunner([...rexPath(), REX_CREATED, REPORTED_WORKING]);
    await dispatch(makeOptions({ rexSession: "Claude", rexBlock: undefined }), run, instant);
    expect(calls.find((argv) => argv[0] === "rex")?.slice(0, 6)).toEqual([
      "rex",
      "window",
      "new",
      "-s",
      "Claude",
      "Fix Thing",
    ]);
  });
});

describe("dispatch to a Rex session by label", () => {
  const dispatchResolving = (options: DispatchOptions, run: Runner) =>
    dispatchWith(options, run, instant, writable, asGiven, resolveRexSession);
  const notFound = (target: string) => fail(`Error: session target "${target}" not found\n`, 3);
  const listed = ok(JSON.stringify({ sessions: [{ session_id: "session:api", label: "api" }] }));
  const sessionCreated = ok(
    JSON.stringify({
      session_id: "session:agents",
      initial_windows: [{ window_id: "window:new", block_ids: ["block:new"] }],
    }),
  );

  test("creates a session for an unknown label with the tab as its first window", async () => {
    const { run, calls } = fakeRunner([
      notFound("Agents"),
      listed,
      ...rexPath(),
      sessionCreated,
      REPORTED_WORKING,
    ]);
    const { record } = await dispatchResolving(makeOptions({ rexSession: "Agents" }), run);
    const rex = calls.filter((argv) => argv[0] === "rex");
    expect(rex.slice(0, 3)).toEqual([
      ["rex", "session", "inspect", "Agents", "--json"],
      ["rex", "ls", "--json"],
      [
        "rex",
        "session",
        "new",
        "Agents",
        "--window",
        "Fix Thing",
        "-c",
        PATH,
        "--json",
        "--",
        "claude",
        "--name",
        "fix-thing",
        "--session-id",
        SESSION,
        "--",
        "do the thing",
      ],
    ]);
    expect(record).toMatchObject({
      target: "block:new",
      rexSession: { id: "session:agents", label: "Agents", created: true },
    });
  });

  test("opens the tab in the session a known label resolves to", async () => {
    const inspected = ok(JSON.stringify({ session_id: "session:api", label: "api" }));
    const { run, calls } = fakeRunner([inspected, ...rexPath(), REX_CREATED, REPORTED_WORKING]);
    const { record } = await dispatchResolving(makeOptions({ rexSession: "api" }), run);
    expect(calls.filter((argv) => argv[0] === "rex").slice(0, 2)).toEqual([
      ["rex", "session", "inspect", "api", "--json"],
      [
        "rex",
        "window",
        "new",
        "-s",
        "session:api",
        "Fix Thing",
        "-c",
        PATH,
        "--focus=false",
        "--json",
        "--",
        "claude",
        "--name",
        "fix-thing",
        "--session-id",
        SESSION,
        "--",
        "do the thing",
      ],
    ]);
    expect(record.rexSession).toEqual({ id: "session:api", label: "api", created: false });
  });

  test.each<{ name: string; session: string; responses: CommandResult[]; message: RegExp }>([
    {
      name: "an unknown session ID",
      session: "session:gone",
      responses: [notFound("session:gone"), listed],
      message: /session target "session:gone" not found/,
    },
    {
      name: "a Rex server that is down",
      session: "Agents",
      responses: [notFound("Agents"), fail("Error: cannot connect to the Rex server\n")],
      message: /cannot connect to the Rex server/,
    },
  ])("fails on $name before creating a worktree", async ({ session, responses, message }) => {
    const { run, calls } = fakeRunner(responses);
    const failure = await failureOf(dispatchResolving(makeOptions({ rexSession: session }), run));
    expect(failure.message).toMatch(message);
    expect(failure.partial).toBeNull();
    expect(calls.every((argv) => argv[0] === "rex")).toBe(true);
  });

  test("creates an unknown session on another host", async () => {
    const { run, calls } = fakeRunner([
      notFound("Agents"),
      listed,
      sessionCreated,
      REPORTED_WORKING,
      ok(`dispatch worktree: /home/ben/src/demo/.worktrees/fix-thing\n`),
    ]);
    const { record } = await dispatchResolving(
      makeOptions({ host: "studio", rexSession: "Agents", rexBlock: undefined }),
      run,
    );
    expect(calls.slice(0, 2)).toEqual([
      ["rex", "-S", "studio", "session", "inspect", "Agents", "--json"],
      ["rex", "-S", "studio", "ls", "--json"],
    ]);
    expect(calls[2]?.slice(0, 14)).toEqual([
      "rex",
      "-S",
      "studio",
      "session",
      "new",
      "Agents",
      "--window",
      "Fix Thing",
      "-c",
      "/repo",
      "--keep-open",
      "--json",
      "--",
      "sh",
    ]);
    expect(record.rexSession).toEqual({ id: "session:agents", label: "Agents", created: true });
  });
});

describe("dispatch worktree", () => {
  test("refuses a read-only worktree admin directory before touching git", async () => {
    const { run, calls } = fakeRunner([GIT_COMMON]);
    const denied: Probe = () => Promise.resolve("/repo/.git/worktrees is not writable");
    const failure = await failureOf(
      dispatchWith(makeOptions(), run, instant, denied, asGiven, knownSession),
    );
    expect(failure.message).toBe("/repo/.git/worktrees is not writable");
    expect(failure.partial).toBeNull();
    expect(calls.map((argv) => argv.slice(3, 5))).toEqual([["worktree", "list"]]);
  });

  test("fetches nothing when the base names no remote", async () => {
    const { run, calls } = fakeRunner([
      GIT_COMMON,
      ok("origin\n"),
      NO_BRANCH,
      NO_BRANCH,
      BASE_OK,
      switched(),
      REX_CREATED,
      REPORTED_WORKING,
    ]);
    await dispatch(makeOptions({ base: "release-2026" }), run, instant);
    expect(calls.filter((argv) => argv[3] === "fetch")).toEqual([]);
  });

  test("falls back to the remote when the HTTPS fetch fails", async () => {
    const { run, calls } = fakeRunner([
      GIT_COMMON,
      REMOTE_LIST,
      NO_BRANCH,
      REMOTE_URL,
      fail("fatal: could not read Username"),
      ok(""),
      NO_BRANCH,
      BASE_OK,
      switched(),
      REX_CREATED,
      REPORTED_WORKING,
    ]);
    await dispatch(makeOptions(), run, instant);
    expect(calls.filter((argv) => argv[3] === "fetch").map((argv) => argv[4])).toEqual([
      "https://github.com/owner/repo.git",
      "origin",
    ]);
  });

  test.each<{ name: string; remotes: CommandResult; head: CommandResult[]; base: string }>([
    {
      name: "upstream's default branch when the checkout has an upstream remote",
      remotes: REMOTE_LIST,
      head: [ok("upstream/trunk\n")],
      base: "upstream/trunk",
    },
    {
      name: "upstream/main when upstream names no default branch",
      remotes: REMOTE_LIST,
      head: [fail("fatal: ref refs/remotes/upstream/HEAD is not a symbolic ref", 128)],
      base: "upstream/main",
    },
    {
      name: "origin/main without an upstream remote",
      remotes: ok("origin\n"),
      head: [],
      base: "origin/main",
    },
  ])("defaults the base to $name", async ({ remotes, head, base }) => {
    const { run, calls } = fakeRunner([
      GIT_COMMON,
      remotes,
      NO_BRANCH,
      ...head,
      REMOTE_URL,
      ok(""),
      NO_BRANCH,
      BASE_OK,
      switched(),
      REX_CREATED,
      REPORTED_WORKING,
    ]);
    await dispatch(makeOptions({ base: undefined }), run, instant);
    const wt = calls.find((argv) => argv[0] === "wt");
    expect(wt?.[wt.indexOf("--base") + 1]).toBe(base);
  });

  test("reports a repository it cannot resolve before touching git", async () => {
    const { run, calls } = fakeRunner([]);
    const refuse = () => Promise.reject(new Error("/nowhere does not exist"));
    const failure = await failureOf(
      dispatchWith(makeOptions({ repo: "/nowhere" }), run, instant, writable, refuse, knownSession),
    );
    expect(failure.message).toBe("/nowhere does not exist");
    expect(failure.partial).toBeNull();
    expect(calls).toEqual([]);
  });

  test("fetches the remote the base names", async () => {
    const { run, calls } = fakeRunner([...rexPath(), REX_CREATED, REPORTED_WORKING]);
    await dispatch(makeOptions({ base: "upstream/main" }), run, instant);
    expect(calls).toContainEqual([
      "git",
      "-C",
      "/repo",
      "fetch",
      "https://github.com/owner/repo.git",
      "+refs/heads/*:refs/remotes/upstream/*",
    ]);
  });

  test("refuses a base that names no commit before creating anything", async () => {
    const { run, calls } = fakeRunner([...PREPARE.slice(0, -1), fail("", 1)]);
    const failure = await failureOf(dispatch(makeOptions(), run, instant));
    expect(failure.message).toMatch(/names no commit in \/repo/);
    expect(calls.filter((argv) => argv[0] === "wt")).toEqual([]);
  });

  test("retries a wt switch that lost the config lock", async () => {
    const { pause, pauses } = recordedPause();
    const { run, calls } = fakeRunner([
      ...PREPARE,
      CONFIG_LOCKED,
      CONFIG_LOCKED,
      switched(),
      REX_CREATED,
      REPORTED_WORKING,
    ]);
    const { record } = await dispatch(makeOptions(), run, pause);
    expect(calls.filter((argv) => argv[3] === "switch")).toHaveLength(3);
    expect(pauses).toEqual([250, 250]);
    expect(record.path).toBe(PATH);
  });

  test("forwards the lock failure once it outlasts the timeout", async () => {
    const { run } = fakeRunner([...PREPARE, CONFIG_LOCKED, CONFIG_LOCKED, CONFIG_LOCKED]);
    const failure = await failureOf(
      dispatch(makeOptions({ timeout: 500 }), run, recordedPause().pause),
    );
    expect(failure.message).toBe(CONFIG_LOCKED.stderr);
    expect(failure.partial).toBeNull();
  });

  test("fails when wt switch prints no worktree path", async () => {
    const { run } = fakeRunner([...PREPARE, ok(JSON.stringify({ action: "created" }))]);
    const failure = await failureOf(dispatch(makeOptions(), run, instant));
    expect(failure.message).toMatch(/^wt -C \/repo/);
    expect(failure.partial).toBeNull();
  });

  const existing = (ref: string) => ok(`refs/heads/fix-thing/nested\n${ref}\n`);

  test.each<{
    name: string;
    branch: string;
    responses: readonly CommandResult[];
    switchArgs: string[];
    checkout: string;
    recorded: string;
    title: string;
    fetched: boolean;
  }>([
    {
      name: "reuses a local branch",
      branch: "fix-thing",
      responses: [
        GIT_COMMON,
        REMOTE_LIST,
        existing("refs/heads/fix-thing"),
        switched(PATH, "existing-branch"),
      ],
      switchArgs: ["fix-thing"],
      checkout: "existing-branch",
      recorded: "fix-thing",
      title: "Fix Thing",
      fetched: false,
    },
    {
      name: "reuses a branch only the remote has",
      branch: "fix-thing",
      responses: [
        ...PREPARE.slice(0, -2),
        existing("refs/remotes/origin/fix-thing"),
        switched(PATH, "existing-branch"),
      ],
      switchArgs: ["fix-thing"],
      checkout: "existing-branch",
      recorded: "fix-thing",
      title: "Fix Thing",
      fetched: true,
    },
    {
      name: "opens the worktree a branch already has",
      branch: "fix-thing",
      responses: [
        GIT_COMMON,
        REMOTE_LIST,
        existing("refs/heads/fix-thing"),
        switched(PATH, "existing-worktree"),
      ],
      switchArgs: ["fix-thing"],
      checkout: "existing-worktree",
      recorded: "fix-thing",
      title: "Fix Thing",
      fetched: false,
    },
    {
      name: "hands a PR reference to wt without fetching or checking the base",
      branch: "pr:42",
      responses: [GIT_COMMON, REMOTE_LIST, switched(PATH, "existing-branch", "fix-pr")],
      switchArgs: ["pr:42"],
      checkout: "existing-branch",
      recorded: "fix-pr",
      title: "PR 42",
      fetched: false,
    },
    {
      name: "hands an MR URL to wt",
      branch: "https://gitlab.com/group/project/-/merge_requests/7",
      responses: [GIT_COMMON, REMOTE_LIST, switched(PATH, "existing-worktree", "fix-mr")],
      switchArgs: ["https://gitlab.com/group/project/-/merge_requests/7"],
      checkout: "existing-worktree",
      recorded: "fix-mr",
      title: "MR 7",
      fetched: false,
    },
  ])("$name", async ({ branch, responses, switchArgs, checkout, recorded, title, fetched }) => {
    const { run, calls } = fakeRunner([...responses, REX_CREATED, REPORTED_WORKING]);
    const { record } = await dispatch(makeOptions({ branch }), run, instant);

    expect(calls.filter((argv) => argv[0] === "wt")).toEqual([
      ["wt", "-C", "/repo", "switch", ...switchArgs, "--no-cd", "--yes", "--format=json"],
    ]);
    expect(calls.some((argv) => argv.includes("--base") || argv.includes("rev-parse"))).toBe(false);
    expect(calls.some((argv) => argv[3] === "fetch")).toBe(fetched);
    expect(record).toMatchObject({ path: PATH, branch: recorded, checkout });
    expect(calls.find((argv) => argv[0] === "rex")?.slice(0, 6)).toEqual([
      "rex",
      "window",
      "new",
      "-s",
      "session:s1",
      title,
    ]);
  });

  test.each([
    { name: "initializes", result: ok(""), expected: undefined },
    {
      name: "records a failure and still starts the session",
      result: fail("fatal: clone of 'vendor/lib' failed\n"),
      expected: "fatal: clone of 'vendor/lib' failed",
    },
  ])("submodules: $name", async ({ result, expected }) => {
    const path = mkdtempSync(join(tmpdir(), "dispatch-submodules-"));
    await Bun.write(join(path, ".gitmodules"), "");
    const { run, calls } = fakeRunner([...rexPath(path), result, REX_CREATED, REPORTED_WORKING]);
    const { record } = await dispatch(makeOptions(), run, instant);
    expect(calls).toContainEqual([
      "git",
      "-C",
      path,
      "submodule",
      "update",
      "--init",
      "--recursive",
    ]);
    expect(record.submoduleError).toBe(expected);
    expect(record.status).toBe("working");
  });

  test("fails the dispatch when the repository cannot list its remotes", async () => {
    const { run } = fakeRunner([GIT_COMMON, fail("fatal: not a git repository\n")]);
    const failure = await failureOf(dispatch(makeOptions(), run, instant));
    expect(failure.message).toMatch(/not a git repository/);
    expect(failure.partial).toBeNull();
  });

  test("names the step when it fails without writing to stderr", async () => {
    const { run } = fakeRunner([{ code: 128, stdout: "", stderr: "  \n" }]);
    const failure = await failureOf(dispatch(makeOptions(), run, instant));
    expect(failure.message).toBe("git -C /repo worktree list --porcelain exited 128");
  });
});

describe("dispatch settings", () => {
  const settingsFile = (path: string) => join(path, ".claude", "settings.local.json");
  const CHECK_IGNORE = (path: string) => [
    "git",
    "-C",
    path,
    "check-ignore",
    "--quiet",
    ".claude/settings.local.json",
  ];
  const patch = mergeSettings(
    { env: { PROBE: "1" } },
    settingsPatch(["Bash(bun test:*)"], ["~/.cache/dispatch-probe"]),
  );

  test("writes a new file and reports the keys", async () => {
    const path = mkdtempSync(join(tmpdir(), "dispatch-settings-"));
    const { run, calls } = fakeRunner([...rexPath(path), ok(""), REX_CREATED, REPORTED_WORKING]);
    const { record } = await dispatch(makeOptions({ settings: patch }), run, instant);

    expect(calls).toContainEqual(CHECK_IGNORE(path));
    expect(record.settings).toEqual([
      "env.PROBE",
      "permissions.allow",
      "sandbox.filesystem.allowWrite",
    ]);
    expect(JSON.parse(await Bun.file(settingsFile(path)).text())).toEqual(patch);
  });

  test("merges into an existing file", async () => {
    const path = mkdtempSync(join(tmpdir(), "dispatch-settings-"));
    await Bun.write(
      settingsFile(path),
      JSON.stringify({
        enabledPlugins: { "x@y": true },
        permissions: { allow: ["Bash(bun test:*)", "Read"] },
      }),
    );
    const { run } = fakeRunner([...rexPath(path), ok(""), REX_CREATED, REPORTED_WORKING]);
    await dispatch(makeOptions({ settings: patch }), run, instant);

    expect(JSON.parse(await Bun.file(settingsFile(path)).text())).toEqual({
      enabledPlugins: { "x@y": true },
      permissions: { allow: ["Bash(bun test:*)", "Read"] },
      env: { PROBE: "1" },
      sandbox: { filesystem: { allowWrite: ["~/.cache/dispatch-probe"] } },
    });
  });

  test.each<{ name: string; ignored: CommandResult; message: RegExp }>([
    { name: "is tracked", ignored: fail("", 1), message: /is not git-ignored in/ },
    { name: "cannot be checked", ignored: fail("fatal: bad\n", 128), message: /fatal: bad/ },
  ])("refuses to write when the file $name", async ({ ignored, message }) => {
    const path = mkdtempSync(join(tmpdir(), "dispatch-settings-"));
    const { run, calls } = fakeRunner([...rexPath(path), ignored]);
    const failure = await failureOf(dispatch(makeOptions({ settings: patch }), run, instant));

    expect(failure.message).toMatch(message);
    expect(failure.partial?.path).toBe(path);
    expect(await Bun.file(settingsFile(path)).exists()).toBe(false);
    expect(calls.filter((argv) => argv[0] === "rex")).toEqual([]);
  });

  test("refuses to overwrite a file that is not JSON", async () => {
    const path = mkdtempSync(join(tmpdir(), "dispatch-settings-"));
    await Bun.write(settingsFile(path), "{ nope");
    const { run } = fakeRunner([...rexPath(path), ok("")]);
    const failure = await failureOf(dispatch(makeOptions({ settings: patch }), run, instant));
    expect(failure.message).toMatch(/is not JSON/);
    expect(await Bun.file(settingsFile(path)).text()).toBe("{ nope");
  });

  test("skips the check when there is nothing to write", async () => {
    const { run, calls } = fakeRunner([...rexPath(), REX_CREATED, REPORTED_WORKING]);
    await dispatch(makeOptions({ settings: settingsPatch([], []) }), run, instant);
    expect(calls.filter((argv) => argv[3] === "check-ignore")).toEqual([]);
  });
});

describe("argument encoding", () => {
  test("round-trips any text", () => {
    hegel.test((tc) => {
      const text = tc.draw(gs.text());
      expect(decodeArg(encodeArg(text), "arg")).toBe(text);
    });
  });

  test.each<{ name: string; text: string }>([
    { name: "a frontmatter prompt", text: "---\ntitle: x\n---\n-leading dash" },
    { name: "shell syntax", text: "'q' \"dq\" $HOME `tick` $(whoami); rm -rf /" },
    { name: "settings JSON", text: JSON.stringify({ permissions: { allow: ["Bash(bun:*)"] } }) },
  ])("encodes $name as one word of base64", ({ text }) => {
    const encoded = encodeArg(text);
    expect(encoded).toMatch(/^[A-Za-z0-9+/]+=*$/);
    expect(decodeArg(encoded, "arg")).toBe(text);
  });

  test("rejects text that is not base64", () => {
    expect(() => decodeArg("not base64!", "--prompt-base64")).toThrow(
      "--prompt-base64 is not base64",
    );
  });
});

describe("dispatch to another host", () => {
  const SETTINGS: Settings = { permissions: { allow: ["Bash(bun test:*)"] } };
  const REMOTE_PATH = "/home/ben/src/demo/.worktrees/fix-thing";
  const remoteOptions = (overrides: Partial<DispatchOptions> = {}) =>
    makeOptions({
      host: "studio",
      rexSession: "work",
      rexBlock: undefined,
      repo: "/home/ben/src/demo",
      settings: SETTINGS,
      ...overrides,
    });
  const capture = ["rex", "-S", "studio", "capture", "-b", "block:new", "--trim"];
  const status = [
    "rex",
    "-S",
    "studio",
    "block",
    "call",
    "-b",
    "block:new",
    "program_status",
    "{}",
  ];

  test("opens a kept-open tab on the host running the launcher with --exec", async () => {
    const shown = ok(`dispatch worktree: ${REMOTE_PATH}\n${WORKING_SCREEN.stdout}`);
    const { run, calls } = fakeRunner([REX_CREATED, REPORTED_WORKING, shown]);
    const { record, root } = await dispatch(remoteOptions(), run, instant);

    const [launch] = calls;
    expect(launch?.slice(0, 16)).toEqual([
      "rex",
      "-S",
      "studio",
      "window",
      "new",
      "-s",
      "work",
      "Fix Thing",
      "-c",
      "/home/ben/src/demo",
      "--keep-open",
      "--focus=false",
      "--json",
      "--",
      "sh",
      "-c",
    ]);
    expect(launch?.[16]).toContain(
      '"$HOME/.claude-repo/plugins/dispatch/skills/dispatch/scripts/dispatch.ts"',
    );
    expect(launch?.slice(17)).toEqual([
      "dispatch",
      "--exec",
      "--repo",
      "/home/ben/src/demo",
      "--branch",
      "fix-thing",
      "--base",
      "origin/main",
      "--name",
      "fix-thing",
      "--timeout",
      "3000",
      "--prompt-base64",
      encodeArg("do the thing"),
      "--settings-base64",
      encodeArg(JSON.stringify(SETTINGS)),
    ]);
    expect(calls.slice(1)).toEqual([status, capture]);
    expect(root).toBe("/home/ben/src/demo");
    expect(formatRecord(record)).toMatchInlineSnapshot(
      `"{"agent":"claude","mux":"rex","target":"block:new","host":"studio","name":"fix-thing","title":"Fix Thing","place":"tab","path":"/home/ben/src/demo/.worktrees/fix-thing","branch":"fix-thing","session":null,"status":"working","settings":["permissions.allow"],"rexSession":{"id":"work","label":"work","created":false},"key":"claude:fix-thing"}"`,
    );
  });

  const NO_ROUTE = fail("no route");
  test.each<{ name: string; responses: CommandResult[]; expected: Status; calls: string[][] }>([
    {
      name: "failed once the launcher prints its marker",
      responses: [NO_REPORT, ok("dispatch failed: base names no commit\n"), NO_ROUTE],
      expected: "failed",
      calls: [status, capture, capture],
    },
    {
      name: "working once claude reports after the worktree is made",
      responses: [NO_REPORT, ok("Cloning…\n"), REPORTED_WORKING, NO_ROUTE],
      expected: "working",
      calls: [status, capture, status, capture],
    },
    {
      name: "unknown when the host stops answering",
      responses: Array.from({ length: 7 }, () => NO_ROUTE),
      expected: "unknown",
      calls: [status, capture, status, capture, status, capture, capture],
    },
  ])("reports $name", async ({ responses, expected, calls: wanted }) => {
    const { run, calls } = fakeRunner([REX_CREATED, ...responses]);
    const { record } = await dispatch(remoteOptions(), run, instant);
    expect(record.status).toBe(expected);
    expect(record.path).toBeNull();
    expect(calls.slice(1)).toEqual(wanted);
  });

  test("omits the settings word when there are none", async () => {
    const { run, calls } = fakeRunner([REX_CREATED, REPORTED_WORKING, NO_ROUTE]);
    await dispatch(remoteOptions({ settings: {} }), run, instant);
    expect(calls[0]).not.toContain("--settings-base64");
  });

  test("records the head branch the host resolved a PR reference to", async () => {
    const shown = ok(
      `dispatch worktree: ${REMOTE_PATH}\ndispatch branch: fix-pr\n${WORKING_SCREEN.stdout}`,
    );
    const { run } = fakeRunner([REX_CREATED, REPORTED_WORKING, shown]);
    const { record } = await dispatch(remoteOptions({ branch: "pr:42" }), run, instant);
    expect(record).toMatchObject({ path: REMOTE_PATH, branch: "fix-pr" });
  });

  test("hands a slug to the host and opens the tab with no working directory", async () => {
    const { run, calls } = fakeRunner([REX_CREATED, REPORTED_WORKING, WORKING_SCREEN]);
    await dispatch(
      remoteOptions({ repo: "backnotprop/plannotator", base: undefined }),
      run,
      instant,
    );
    const [launch = []] = calls;
    expect(launch.slice(0, launch.indexOf("--"))).not.toContain("-c");
    expect(launch).not.toContain("--base");
    expect(launch[launch.indexOf("--repo") + 1]).toBe("backnotprop/plannotator");
  });

  test("leaves no record when the host refuses the tab", async () => {
    const { run } = fakeRunner([fail("connect: host studio is unreachable")]);
    const failure = await failureOf(dispatch(remoteOptions(), run, instant));
    expect(failure.message).toMatch(/unreachable/);
    expect(failure.partial).toBeNull();
  });
});

describe("remote launcher", () => {
  const launch = async (env: Record<string, string>) => {
    const argv = remoteCommand(makeOptions({ prompt: "it's $HOME" }), "fix-thing");
    const proc = Bun.spawn(argv, { stdin: "ignore", stdout: "pipe", stderr: "pipe", env });
    const [stdout, code] = await Promise.all([new Response(proc.stdout).text(), proc.exited]);
    return { stdout, code };
  };
  const bunDir = join(process.execPath, "..");

  test("expands $HOME on the host and hands every word to the script", async () => {
    const home = mkdtempSync(join(tmpdir(), "dispatch-home-"));
    await Bun.write(
      join(home, ".claude-repo/plugins/dispatch/skills/dispatch/scripts/dispatch.ts"),
      "console.log(JSON.stringify(process.argv.slice(2)));\n",
    );
    const { stdout, code } = await launch({ HOME: home, PATH: `${bunDir}:/usr/bin:/bin` });
    expect(code).toBe(0);
    const words = z.array(z.string()).parse(JSON.parse(stdout));
    expect(words.slice(0, 2)).toEqual(["--exec", "--repo"]);
    expect(decodeArg(words[words.indexOf("--prompt-base64") + 1] ?? "", "prompt")).toBe(
      "it's $HOME",
    );
  });

  test.each<{ name: string; path: string; expected: RegExp }>([
    {
      name: "the script is not deployed",
      path: "",
      expected: /dispatch failed: .* is not deployed/,
    },
    {
      name: "bun is not on PATH",
      path: "/usr/bin:/bin",
      expected: /dispatch failed: bun is not on PATH/,
    },
  ])("prints the failure marker when $name", async ({ path, expected }) => {
    const home = mkdtempSync(join(tmpdir(), "dispatch-home-"));
    const { stdout, code } = await launch({
      HOME: home,
      PATH: path === "" ? `${bunDir}:/usr/bin:/bin` : path,
    });
    expect(code).toBe(1);
    expect(stdout).toMatch(expected);
    expect(classifyScreen(stdout)).toBe("failed");
  });
});

describe("exec on the host", () => {
  const recordedStart = (): { start: Start; starts: { argv: string[]; cwd: string }[] } => {
    const starts: { argv: string[]; cwd: string }[] = [];
    const start: Start = (argv, cwd) => {
      starts.push({ argv: [...argv], cwd });
      return Promise.resolve(0);
    };
    return { start, starts };
  };
  const execOptions = {
    repo: "/repo",
    branch: "fix-thing",
    base: "origin/main",
    timeout: 3000,
    name: "fix-thing",
    prompt: "-do the thing",
  };

  test("prepares the worktree and settings, then runs claude under Remote Control", async () => {
    const path = mkdtempSync(join(tmpdir(), "dispatch-exec-"));
    const settings = { permissions: { allow: ["Read"] } };
    const { run, calls } = fakeRunner([...rexPath(path), ok("")]);
    const { start, starts } = recordedStart();
    const code = await execSession({ ...execOptions, settings }, run, instant, start);

    expect(code).toBe(0);
    expect(calls).toContainEqual(WT_SWITCH);
    expect(calls.filter((argv) => argv[0] === "rex")).toEqual([]);
    expect(JSON.parse(await Bun.file(join(path, ".claude", "settings.local.json")).text())).toEqual(
      settings,
    );
    expect(starts).toEqual([
      {
        argv: [
          "claude",
          "--name",
          "fix-thing",
          "--remote-control",
          "fix-thing",
          "--",
          "-do the thing",
        ],
        cwd: path,
      },
    ]);
  });

  test("starts nothing when the worktree cannot be made", async () => {
    const { run } = fakeRunner([...PREPARE.slice(0, -1), fail("", 1)]);
    const { start, starts } = recordedStart();
    const failure = await failureOf(execSession(execOptions, run, instant, start));
    expect(failure.message).toMatch(/names no commit/);
    expect(starts).toEqual([]);
  });
});

const LedgerRow = z.object({
  ts: z.string(),
  task: z.string(),
  repo: z.string(),
  branch: z.string(),
  path: z.string(),
  mux: z.literal("rex"),
  target: z.string().nullable(),
  host: z.string().nullable(),
  name: z.string(),
  session: z.string().nullable(),
  sender: z.string().nullable(),
  outcome: z.enum(["dispatched", "orphaned", "failed"]),
});

describe("cli", () => {
  const script = join(import.meta.dir, "dispatch.ts");
  const dir = mkdtempSync(join(tmpdir(), "dispatch-cli-"));
  const filled = join(dir, "prompt.txt");
  const badJson = join(dir, "bad.json");
  const rex = { REX_BLOCK: "block:1" };

  beforeAll(async () => {
    await Bun.write(filled, "do the thing\n");
    await Bun.write(badJson, "[1]");
  });

  test.each<{
    name: string;
    args: string[];
    env: Record<string, string>;
    status: number;
    expected: RegExp;
  }>([
    {
      name: "no branch",
      args: ["--prompt", filled],
      env: rex,
      status: 2,
      expected: /--branch is required/,
    },
    {
      name: "a bad branch",
      args: ["--branch", "bad branch", "--prompt", filled],
      env: rex,
      status: 1,
      expected: /must match/,
    },
    {
      name: "a missing prompt file",
      args: ["--branch", "ok", "--prompt", "/nope/gone.txt"],
      env: rex,
      status: 2,
      expected: /cannot read/,
    },
    {
      name: "an empty prompt",
      args: ["--branch", "ok", "--prompt", "/dev/null"],
      env: rex,
      status: 2,
      expected: /prompt is empty/,
    },
    {
      name: "a non-numeric timeout",
      args: ["--branch", "ok", "--prompt", filled, "--timeout", "abc"],
      env: rex,
      status: 2,
      expected: /--timeout must be a positive/,
    },
    {
      name: "no multiplexer",
      args: ["--branch", "ok", "--prompt", filled],
      env: {},
      status: 2,
      expected: /pass --mux rex or --mux bg/,
    },
    {
      name: "a Rex tab from outside Rex without --session",
      args: ["--branch", "ok", "--prompt", filled, "--mux", "rex"],
      env: {},
      status: 1,
      expected: /pass --session <id or label>/,
    },
    {
      name: "an unknown multiplexer",
      args: ["--branch", "ok", "--prompt", filled, "--mux", "tmux"],
      env: rex,
      status: 2,
      expected: /--mux must be one of rex, bg/,
    },
    {
      name: "settings JSON that is not an object",
      args: ["--branch", "ok", "--prompt", filled, "--settings-json", badJson],
      env: rex,
      status: 2,
      expected: /must hold a JSON object/,
    },
    {
      name: "a host with only this machine's Rex pane",
      args: ["--branch", "ok", "--prompt", filled, "--host", "studio"],
      env: rex,
      status: 1,
      expected: /--host needs --session naming a session on studio/,
    },
    {
      name: "a host under bg",
      args: [
        "--branch",
        "ok",
        "--prompt",
        filled,
        "--host",
        "studio",
        "--session",
        "work",
        "--mux",
        "bg",
      ],
      env: {},
      status: 1,
      expected: /--host needs --mux rex/,
    },
    {
      name: "a run inside the sandbox",
      args: ["--branch", "ok", "--prompt", filled],
      env: { SANDBOX_RUNTIME: "1" },
      status: 1,
      expected:
        /^SANDBOX_RUNTIME is set, so this ran inside the Claude Code sandbox\. Run dispatch-agent as the whole Bash command/,
    },
  ])("rejects $name", async ({ args, env, status, expected }) => {
    const {
      REX_BLOCK: _block,
      REX_SESSION: _session,
      SANDBOX_RUNTIME: _sandbox,
      ...inherited
    } = process.env;
    const proc = Bun.spawn(["bun", script, ...args], {
      stdin: "ignore",
      stdout: "pipe",
      stderr: "pipe",
      env: { ...inherited, ...env },
    });
    const [stderr, code] = await Promise.all([new Response(proc.stderr).text(), proc.exited]);
    expect(code).toBe(status);
    expect(stderr).toMatch(expected);
  });

  test.each<{ name: string; args: string[]; expected: RegExp }>([
    { name: "no branch", args: ["--name", "n"], expected: /--branch is required/ },
    { name: "no name", args: ["--branch", "ok"], expected: /--name is required/ },
    {
      name: "a prompt that is not base64",
      args: ["--branch", "ok", "--name", "n", "--prompt-base64", "!!"],
      expected: /--prompt-base64 is not base64/,
    },
    {
      name: "a bad branch",
      args: ["--branch", "bad branch", "--name", "n", "--prompt-base64", encodeArg("x")],
      expected: /must match/,
    },
  ])("marks an --exec failure on screen for $name", async ({ args, expected }) => {
    const proc = Bun.spawn(["bun", script, "--exec", ...args], {
      stdin: "ignore",
      stdout: "pipe",
      stderr: "pipe",
    });
    const [stdout, code] = await Promise.all([new Response(proc.stdout).text(), proc.exited]);
    expect(code).toBe(1);
    expect(stdout).toMatch(expected);
    expect(classifyScreen(stdout)).toBe("failed");
  });
});

describe("spawnRunner", () => {
  test("reports a missing binary as a result rather than throwing", async () => {
    const result = await spawnRunner(["dispatch-does-not-exist-9f3a"]);
    expect(result.code).toBe(127);
    expect(result.stderr).toMatch(/dispatch-does-not-exist-9f3a/);
  });

  test("runs in the given directory and unsets variables mapped to undefined", async () => {
    const dir = await realpath(mkdtempSync(join(tmpdir(), "dispatch-cwd-")));
    process.env.DISPATCH_DROP = "inherited";
    try {
      const result = await spawnRunner(
        ["sh", "-c", "pwd; printenv DISPATCH_KEEP; printenv DISPATCH_DROP || echo unset"],
        { cwd: dir, env: { DISPATCH_KEEP: "kept", DISPATCH_DROP: undefined } },
      );
      expect(result.stdout).toBe(`${dir}\nkept\nunset\n`);
    } finally {
      delete process.env.DISPATCH_DROP;
    }
  });
});

describe("probeWorktreeAdmin", () => {
  let locked: string | null = null;
  afterEach(async () => {
    if (locked != null) {
      await spawnRunner(["chmod", "755", locked]);
    }
    locked = null;
  });

  const initRepo = async (): Promise<string> => {
    const repo = await realpath(mkdtempSync(join(tmpdir(), "dispatch-probe-")));
    expect((await spawnRunner(["git", "init", "--quiet", repo])).code).toBe(0);
    return repo;
  };

  test("accepts a writable repository and leaves nothing behind", async () => {
    const repo = await initRepo();
    expect(await probeWorktreeAdmin(repo)).toBeNull();
    expect(await readdir(join(repo, ".git", "worktrees"))).toEqual([]);
  });

  test("names the bare-command fix when the admin directory is read-only", async () => {
    const repo = await initRepo();
    locked = join(repo, ".git", "worktrees");
    await Bun.write(join(locked, ".keep"), "");
    expect((await spawnRunner(["chmod", "555", locked])).code).toBe(0);
    const message = await probeWorktreeAdmin(repo);
    expect(message?.replace(repo, "<repo>")).toMatchInlineSnapshot(
      `"<repo>/.git/worktrees is not writable, so this ran inside the Claude Code sandbox. Run dispatch-agent as the whole Bash command, with no cd, env prefix, pipe, chain, or loop, so its sandbox.excludedCommands entry applies. Issue one Bash call per dispatch. If it already was the whole command, the deployed settings lack dispatch-agent:* in excludedCommands."`,
    );
  });
});

describe("sandboxRefusal", () => {
  test.each<{ name: string; value: string | undefined; refused: boolean }>([
    { name: "sandboxed", value: "1", refused: true },
    { name: "unset", value: undefined, refused: false },
    { name: "empty", value: "", refused: false },
  ])("$name", ({ value, refused }) => {
    expect(sandboxRefusal({ SANDBOX_RUNTIME: value }) != null).toBe(refused);
  });

  test("names the bare-command fix", () => {
    expect(sandboxRefusal({ SANDBOX_RUNTIME: "1" })).toMatchInlineSnapshot(
      `"SANDBOX_RUNTIME is set, so this ran inside the Claude Code sandbox. Run dispatch-agent as the whole Bash command, with no cd, env prefix, pipe, chain, or loop, so its sandbox.excludedCommands entry applies. Issue one Bash call per dispatch. If it already was the whole command, the deployed settings lack dispatch-agent:* in excludedCommands."`,
    );
  });
});

describe("ledger", () => {
  test("appends a row under the data-dir override", async () => {
    const stateDir = resolveStateDir(mkdtempSync(join(tmpdir(), "dispatch-ledger-")));
    const row = {
      ts: "2026-09-17T00:00:00.000Z",
      task: "do the thing",
      repo: "/repo",
      branch: "fix-thing",
      path: PATH,
      mux: "rex" as const,
      target: "block:new",
      host: null,
      name: "fix-thing",
      session: null,
      sender: "caller",
      outcome: "dispatched" as const,
    };

    appendDispatch(row, stateDir);
    appendDispatch({ ...row, branch: "other" }, stateDir);

    const rows = (await Bun.file(ledgerPath(stateDir)).text())
      .trimEnd()
      .split("\n")
      .map((line) => LedgerRow.parse(JSON.parse(line)));
    expect(rows).toEqual([row, { ...row, branch: "other" }]);
  });

  test("defaults to the XDG state dir, then to ~/.local/state", () => {
    expect(resolveStateDir(undefined, { HOME: "/h", XDG_STATE_HOME: "/s" })).toBe(
      "/s/dispatch-agent",
    );
    expect(resolveStateDir(undefined, { HOME: "/h", XDG_STATE_HOME: "" })).toBe(
      "/h/.local/state/dispatch-agent",
    );
    expect(resolveStateDir("/override", { HOME: "/h" })).toBe("/override");
  });

  test("moves a ledger left in the plugin data dir, once", async () => {
    const home = mkdtempSync(join(tmpdir(), "dispatch-home-"));
    const legacy = join(home, ".claude/plugins/data/dispatch-bendrucker/dispatches.jsonl");
    await Bun.write(legacy, "old\n");
    const state = resolveStateDir(undefined, { HOME: home });
    expect(await Bun.file(ledgerPath(state)).text()).toBe("old\n");
    expect(await Bun.file(legacy).exists()).toBe(false);

    await Bun.write(legacy, "stale\n");
    resolveStateDir(undefined, { HOME: home });
    expect(await Bun.file(ledgerPath(state)).text()).toBe("old\n");
  });
});
