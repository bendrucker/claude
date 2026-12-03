import { Database } from "bun:sqlite";
import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";

const Hooks = z.object({
  hooks: z.record(
    z.string(),
    z.array(z.object({ hooks: z.array(z.object({ command: z.string() })) })),
  ),
});

const config = Hooks.parse(await Bun.file(join(import.meta.dirname, "hooks.json")).json());
const home = mkdtempSync(join(tmpdir(), "atuin-hooks-"));

function command(event: string): string {
  const entry = config.hooks[event]?.[0]?.hooks[0];
  if (!entry) throw new Error(`hooks.json has no ${event} hook`);
  return entry.command;
}

async function fire(event: string, payload: Record<string, unknown>): Promise<number> {
  const proc = Bun.spawn(["sh", "-c", command(event)], {
    env: {
      ...process.env,
      HOME: home,
      XDG_CONFIG_HOME: join(home, ".config"),
      XDG_DATA_HOME: join(home, ".local/share"),
    },
    stdin: new Blob([
      JSON.stringify({
        hook_event_name: event,
        session_id: "s1",
        cwd: home,
        tool_name: "Bash",
        ...payload,
      }),
    ]),
    stdout: "pipe",
    stderr: "pipe",
  });
  expect(await new Response(proc.stdout).text()).toBe("");
  return proc.exited;
}

const Row = z.object({
  command: z.string(),
  exit: z.number(),
  author: z.string(),
  author_kind: z.number(),
});

describe("atuin agent hooks", () => {
  let rows: z.infer<typeof Row>[];

  beforeAll(async () => {
    const run = async (id: string, cmd: string, end: Record<string, unknown>) => {
      expect(await fire("PreToolUse", { tool_use_id: id, tool_input: { command: cmd } })).toBe(0);
      const event = "error" in end ? "PostToolUseFailure" : "PostToolUse";
      expect(await fire(event, { tool_use_id: id, tool_input: { command: cmd }, ...end })).toBe(0);
    };
    await run("t1", "echo hi", { tool_response: { stdout: "hi", stderr: "", interrupted: false } });
    await run("t2", "false", { error: "Exit code 3" });

    const db = new Database(join(home, ".atuin/data/history.db"), { readonly: true });
    rows = z
      .array(Row)
      .parse(
        db.query("SELECT command, exit, author, author_kind FROM history ORDER BY timestamp").all(),
      );
    db.close();
  });

  test("records each Bash call as an agent-authored row", () => {
    expect(rows.map((r) => [r.author, r.author_kind])).toEqual([
      ["claude-code", 2],
      ["claude-code", 2],
    ]);
  });

  test("takes the exit code from the failure event and 0 from success", () => {
    expect(rows.map((r) => [r.command, r.exit])).toEqual([
      ["echo hi", 0],
      ["false", 3],
    ]);
  });
});
