import type { EngineInterface, On } from "claude-code";
import { describe, expect, test } from "claude-code/testing";
import type { Engine } from "claude-code/testing";
import type { JsonObject } from "../../../packages/decode/index";

type ModEventsInput = Parameters<EngineInterface["modEvents"]["emit"]>[0];

interface World {
  /** Each source's settings. */
  settings: Record<string, JsonObject> | Error;
  ran: string[];
  events: ModEventsInput[];
  /** Whether auto mode refuses Code Mode cells. */
  refuse: boolean;
}

const REFUSAL =
  "Permission for this action was denied by the Claude Code auto mode classifier.\n\nThe script did not run, so none of its assignments or calls happened.";

function worldOf(on: On): World {
  const world: World = {
    settings: {
      local: { sandbox: { enabled: true } },
      user: { sandbox: { excludedCommands: ["git:*", "agent-browser:*"] } },
    },
    ran: [],
    events: [],
    refuse: false,
  };
  on("engine.create", async ($, e, next) => ({
    ...(await next(e)),
    modEvents: { emit: () => Promise.resolve() },
  }));
  on("modEvents.emit", ($, e) => (world.events.push(e), { value: undefined }));
  on("settings.read", ($, e) => {
    if (world.settings instanceof Error) {
      throw world.settings;
    }
    return { value: world.settings[e.source ?? ""] ?? {} };
  });
  on("session.cwd", () => ({ value: "/repo" }));
  on("tool.call", ($, e) => {
    if (e.tool === "Bash") {
      world.ran.push(e.command);
    }
    if ((e.tool as string) === "REPL" && world.refuse) {
      return { isError: true, result: null, text: REFUSAL };
    }
    return { result: "ok" };
  });
  return world;
}

const bypass = ($: Engine, command: string, agentId?: string) =>
  // The engine sets agentId from the loop. The kit's call type leaves it out.
  $.tool.call({
    tool: "Bash",
    command,
    dangerouslyDisableSandbox: true,
    tool_use_id: "toolu_1",
    ...(agentId && { agentId }),
  });

const cell = ($: Engine, code: string, agentId?: string) => {
  const input = { tool: "REPL", code, tool_use_id: "toolu_2", ...(agentId && { agentId }) };
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion, quality/no-chained-type-assertions -- REPL is missing from the generated tool table.
  return $.tool.call(input as unknown as Parameters<Engine["tool"]["call"]>[0]);
};

const FLAGGED = `await tools.Bash({command: 'cd /repo && git push 2>&1 | tail -2', dangerouslyDisableSandbox: true});
await tools.Bash({command: 'cargo build', dangerouslyDisableSandbox: true});`;

describe("Code Mode cells", () => {
  test("notes Code Mode once per loop", async ($, on) => {
    const world = worldOf(on);

    const first = await cell($, "1 + 1");
    expect(first.context?.join("\n")).toContain("judges a cell as a whole");
    expect((await cell($, "2 + 2")).context).toBeUndefined();
    expect((await cell($, "3 + 3", "a1")).context).toHaveLength(1);
    expect(world.events.map((e) => e.detail?.noted)).toEqual([true, false, true]);
  });

  test("names the escaping forms on a refused cell that set the flag", async ($, on) => {
    const world = worldOf(on);
    await cell($, "1 + 1");
    world.refuse = true;

    const result = await cell($, FLAGGED);
    expect(result.isError).toBe(true);
    expect(result.context).toHaveLength(1);
    expect(result.context?.[0]).toContain("refused that cell as a whole");
    expect(result.context?.[0]).toContain("\n    git push 2>&1\n");
    expect(world.events.at(-1)?.detail).toEqual({
      flagged: 2,
      refused: true,
      escaping: 1,
      noted: true,
      agent: null,
    });
  });

  test("adds no refusal note to a cell that ran or set no flag", async ($, on) => {
    const world = worldOf(on);
    await cell($, "1 + 1");

    expect((await cell($, FLAGGED)).context).toBeUndefined();
    world.refuse = true;
    expect((await cell($, "await tools.Bash({command: 'git status'})")).context).toBeUndefined();
    expect(world.events.at(-1)?.detail).toMatchObject({ flagged: 0, refused: true });
  });

  test("stays quiet while the sandbox is off", async ($, on) => {
    const world = worldOf(on);
    world.settings = { user: { sandbox: { enabled: false } } };
    world.refuse = true;

    expect((await cell($, FLAGGED)).context).toBeUndefined();
    expect(world.events).toEqual([]);
  });
});

describe("register", () => {
  test("runs a scaffolded bypass, reminds of the escaping form, and records it", async ($, on) => {
    const world = worldOf(on);

    const result = await bypass($, "cd /repo && git push 2>&1 | tail -5");
    expect(result.deny).toBeUndefined();
    expect(result.context?.join("\n")).toContain("    git push");
    expect(world.ran).toEqual(["cd /repo && git push 2>&1 | tail -5"]);
    expect(world.events).toEqual([
      {
        mod: "sandbox",
        event: "bypass",
        detail: {
          verdict: "remind",
          reason: null,
          scaffolds: ["cd", "filter"],
          verbs: ["git"],
          agent: null,
          repeat: 0,
        },
      },
    ]);
  });

  test("counts reminders per loop", async ($, on) => {
    const world = worldOf(on);

    await bypass($, "git status");
    await bypass($, "git status");
    await bypass($, "git status", "a1");
    expect(world.events.map((e) => e.detail?.repeat)).toEqual([0, 1, 0]);
  });

  test("lets a bypass with no escaping form run and records why", async ($, on) => {
    const world = worldOf(on);

    const result = await bypass($, "git status && bun test");
    expect(result.context).toBeUndefined();
    expect(world.ran).toEqual(["git status && bun test"]);
    expect(world.events[0]?.detail).toMatchObject({ verdict: "allow", reason: "unmatched" });
  });

  test("keeps a subagent's cd, whose shell may start in its own worktree", async ($, on) => {
    const world = worldOf(on);

    const command = "cd /repo && git status";
    const result = await bypass($, command, "a1");
    expect(result.context).toBeUndefined();
    expect(world.ran).toEqual([command]);
    expect(world.events[0]?.detail).toMatchObject({ reason: "cd-elsewhere", agent: "a1" });
  });

  test("ignores a call without the flag", async ($, on) => {
    const world = worldOf(on);

    await $.tool.call({ tool: "Bash", command: "git status", tool_use_id: "toolu_1" });
    expect(world.ran).toEqual(["git status"]);
    expect(world.events).toEqual([]);
  });

  test("reads excludedCommands from every source, and none while the sandbox is off", async ($, on) => {
    const world = worldOf(on);

    world.settings = {
      local: { sandbox: { enabled: true } },
      user: { sandbox: { excludedCommands: ["git:*"] } },
      project: { sandbox: { excludedCommands: ["ssh:*"] } },
    };
    const note = async (command: string) => (await bypass($, command)).context?.join("\n");
    expect(await note("git status")).toContain("`git:*`");
    expect(await note("ssh vm uptime")).toContain("`ssh:*`");
    expect(await note("aws s3 ls")).toBeUndefined();

    world.settings = {
      user: { sandbox: { enabled: true, excludedCommands: ["ssh:*"] } },
      local: { sandbox: { enabled: false } },
    };
    expect(await note("ssh vm uptime")).toBeUndefined();
    world.settings = { project: { sandbox: { excludedCommands: ["ssh:*"] } } };
    expect(await note("ssh vm uptime")).toBeUndefined();
    expect(world.ran).toHaveLength(5);
  });

  test("fails open when the settings cannot be read", async ($, on) => {
    const world = worldOf(on);
    world.settings = new Error("unreadable");

    const result = await bypass($, "git status");
    expect(result.context).toBeUndefined();
    expect(world.ran).toEqual(["git status"]);
    expect(world.events.map((e) => e.event)).toEqual(["error"]);
  });
});
