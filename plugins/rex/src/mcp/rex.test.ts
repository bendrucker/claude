import { describe, expect, test } from "bun:test";
import { agentStatus, capturePane, listPanes, programName } from "./rex";
import type { Exec } from "./rex";
import type { Json } from "../../../../packages/decode/index";

const SHELL = "block:01a25bdd-3112-7ad0-aa4d-3d620f65a854";
const AGENT = "block:01a25bdb-f071-77d2-872a-21e7e1e5e0d2";
const BROWSER = "block:01a260bb-0000-7000-8000-000000000000";
const GONE = "block:01a260bb-7f08-7b78-9185-bd61f348370e";

/** Answers each rex argv from a table and records the calls, failing on any it doesn't know. */
function fakeRex(responses: Record<string, Json | Error>): Exec & { calls: string[][] } {
  const calls: string[][] = [];
  const exec = (args: string[]) => {
    calls.push(args);
    const key = args.join(" ");
    if (!(key in responses)) {
      return Promise.reject(new Error(`unexpected rex ${key}`));
    }
    const value = responses[key];
    if (value instanceof Error) {
      return Promise.reject(value);
    }
    return Promise.resolve(typeof value === "string" ? value : JSON.stringify(value));
  };
  return Object.assign(exec, { calls });
}

const LISTING = {
  "ls --json": {
    sessions: [{ session_id: "session:01a25bdd-3112-7a14-900d-f8ea87cf8b29", label: "claude" }],
  },
  "window ls -s session:01a25bdd-3112-7a14-900d-f8ea87cf8b29 --json": {
    windows: [{ window_id: "window:a", label: "Claude Code" }, { window_id: "window:b" }],
  },
  "block ls -s session:01a25bdd-3112-7a14-900d-f8ea87cf8b29 --json": {
    blocks: [
      {
        block_id: AGENT,
        label: "shell",
        window_id: "window:a",
        creator_name: "com.superlogical.terminal",
      },
      {
        block_id: SHELL,
        label: "shell",
        window_id: "window:b",
        creator_name: "com.superlogical.terminal",
      },
      { block_id: GONE, creator_name: "com.superlogical.terminal" },
      { block_id: BROWSER, window_id: "window:a", creator_name: "com.superlogical.browser" },
    ],
  },
  [`block call -b ${AGENT} process`]: {
    foreground: { name: "2.1.314", argv0: "claude", cwd: "/Users/ben/src/bendrucker/claude" },
  },
  [`block call -b ${AGENT} program_status`]: {
    records: [
      { app: "zsh", state: "working" },
      { app: "claude-code", state: "blocked", kind: "permission", msg: "Bash" },
    ],
  },
  [`block call -b ${SHELL} process`]: { foreground: { name: "zsh", argv0: "-zsh", cwd: "/tmp" } },
  [`block call -b ${SHELL} program_status`]: { records: [] },
  [`block call -b ${GONE} process`]: new Error("rex block call exited 1"),
  [`block call -b ${GONE} program_status`]: "not json",
};

describe("listPanes", () => {
  test("lists terminal panes with program, cwd, tab, and agent status", async () => {
    expect(await listPanes(fakeRex(LISTING))).toEqual([
      {
        session: "claude",
        tab: "Claude Code",
        block_id: AGENT,
        label: "shell",
        program: "claude",
        cwd: "/Users/ben/src/bendrucker/claude",
        agent: { state: "blocked", kind: "permission", msg: "Bash" },
      },
      {
        session: "claude",
        tab: "window:b",
        block_id: SHELL,
        label: "shell",
        program: "zsh",
        cwd: "/tmp",
        agent: null,
      },
      {
        session: "claude",
        tab: "detached",
        block_id: GONE,
        label: null,
        program: null,
        cwd: null,
        agent: null,
      },
    ]);
  });

  test("skips non-terminal blocks without calling into them", async () => {
    const rex = fakeRex(LISTING);
    await listPanes(rex);
    expect(rex.calls.some((args) => args.includes(BROWSER))).toBe(false);
  });

  // A Rex API change should fail the tool call loudly rather than list nothing.
  test("rejects a session listing in an unexpected shape", () => {
    expect(listPanes(fakeRex({ "ls --json": [{ id: "x" }] }))).rejects.toThrow();
  });

  test("propagates a failed session listing", () => {
    expect(listPanes(fakeRex({ "ls --json": new Error("rex ls exited 1") }))).rejects.toThrow(
      "rex ls exited 1",
    );
  });
});

describe("programName", () => {
  test.each<[string, Parameters<typeof programName>[0], string | null]>([
    ["strips the login-shell dash", { argv0: "-zsh", name: "zsh" }, "zsh"],
    ["prefers argv0 over a version-string name", { argv0: "claude", name: "2.1.314" }, "claude"],
    ["takes the basename of a path", { argv0: "/opt/homebrew/bin/nvim" }, "nvim"],
    ["falls back to the name", { name: "tail" }, "tail"],
    ["returns null without a foreground", null, null],
  ])("%s", (_name, foreground, expected) => {
    expect(programName(foreground)).toBe(expected);
  });
});

describe("agentStatus", () => {
  test("prefers effective_app over app", () => {
    expect(agentStatus([{ app: "node", effective_app: "claude-code", state: "done" }])).toEqual({
      state: "done",
      kind: null,
      msg: null,
    });
  });

  test("returns null without a Claude Code record", () => {
    expect(agentStatus([{ app: "zsh", state: "working" }])).toBeNull();
  });
});

describe("capturePane", () => {
  test("captures trimmed, unwrapped scrollback for one block", async () => {
    const rex = fakeRex({ [`capture -b ${SHELL} --trim --unwrap`]: "$ ls\nREADME.md\n" });
    expect(await capturePane(rex, SHELL)).toBe("$ ls\nREADME.md\n");
  });
});
