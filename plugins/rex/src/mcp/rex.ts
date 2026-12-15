import { basename } from "node:path";
import { z } from "zod";

const REX_TIMEOUT_MS = 15_000;

/** Runs one `rex` command and resolves to its stdout. */
export type Exec = (args: string[]) => Promise<string>;

/**
 * Spawns the `rex` CLI with an argument array, never a shell. tailgate runs
 * this server under launchd, whose PATH lacks the Rex Server bundle, so the
 * deployment sets `REX_BIN` to the binary's absolute path.
 *
 * A failure names the subcommand and exit code only. rex's stderr can carry a
 * server address, and the error text reaches the MCP client, so stderr goes to
 * this process's own stderr, which tailgate logs.
 */
export function spawnRex(bin: string = process.env.REX_BIN ?? "rex"): Exec {
  return async (args) => {
    const proc = Bun.spawn([bin, ...args], {
      stdin: "ignore",
      stdout: "pipe",
      stderr: "pipe",
      timeout: REX_TIMEOUT_MS,
    });
    const [stdout, stderr, code] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]);
    if (code !== 0) {
      process.stderr.write(
        `${JSON.stringify({ component: "rex-mcp", args: args.slice(0, 2), code, stderr })}\n`,
      );
      throw new Error(`rex ${args.slice(0, 2).join(" ")} exited ${code}`);
    }
    return stdout;
  };
}

const Sessions = z.object({
  sessions: z.array(z.object({ session_id: z.string(), label: z.string() })),
});
const Windows = z.object({
  windows: z.array(z.object({ window_id: z.string(), label: z.string().nullish() })),
});
const Blocks = z.object({
  blocks: z.array(
    z.object({
      block_id: z.string(),
      label: z.string().nullish(),
      window_id: z.string().nullish(),
      creator_name: z.string().nullish(),
    }),
  ),
});
const ProcessResult = z.object({
  foreground: z
    .object({ argv0: z.string().nullish(), name: z.string().nullish(), cwd: z.string().nullish() })
    .nullish(),
});
const StatusResult = z.object({
  records: z
    .array(
      z.object({
        app: z.string().nullish(),
        effective_app: z.string().nullish(),
        state: z.string().nullish(),
        kind: z.string().nullish(),
        msg: z.string().nullish(),
      }),
    )
    .nullish(),
});

type Foreground = NonNullable<z.infer<typeof ProcessResult>["foreground"]>;
type StatusRecord = NonNullable<z.infer<typeof StatusResult>["records"]>[number];

const TERMINAL_CREATOR = "com.superlogical.terminal";

export interface AgentStatus {
  state: string | null;
  kind: string | null;
  msg: string | null;
}

export interface Pane {
  session: string;
  tab: string;
  block_id: string;
  label: string | null;
  program: string | null;
  cwd: string | null;
  agent: AgentStatus | null;
}

async function json<S extends z.ZodType>(
  exec: Exec,
  schema: S,
  args: string[],
): Promise<z.infer<S>> {
  return schema.parse(JSON.parse(await exec([...args, "--json"])));
}

/**
 * Calls a method a block provides. A pane that exited between the listing and
 * the call, or a block without the method, leaves its fields empty rather than
 * failing the whole listing.
 */
async function blockCall<S extends z.ZodType>(
  exec: Exec,
  schema: S,
  block: string,
  method: string,
): Promise<z.infer<S> | null> {
  let output: string;
  try {
    output = await exec(["block", "call", "-b", block, method]);
  } catch (error) {
    // A pane that exited after `block ls`, or one without this method, is safe
    // to list with empty fields. spawnRex has already logged rex's stderr.
    process.stderr.write(
      `${JSON.stringify({ component: "rex-mcp", block, method, error: String(error) })}\n`,
    );
    return null;
  }
  let value: unknown;
  try {
    value = JSON.parse(output);
  } catch (error) {
    if (!(error instanceof SyntaxError)) {
      throw error;
    }
    return null;
  }
  const parsed = schema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/**
 * A login shell's argv0 is `-zsh`, and Claude Code's process name is its
 * version string, so argv0 names the program better than the process name.
 */
export function programName(foreground: Foreground | null | undefined): string | null {
  const name = foreground?.argv0 ?? foreground?.name ?? "";
  return name === "" ? null : basename(name.replace(/^-/, ""));
}

/** The Claude Code status record a pane reported over OSC 7501, if any. */
export function agentStatus(records: StatusRecord[] | null | undefined): AgentStatus | null {
  const record = records?.find((r) => (r.effective_app ?? r.app) === "claude-code");
  return record
    ? { state: record.state ?? null, kind: record.kind ?? null, msg: record.msg ?? null }
    : null;
}

/** Every terminal pane across every Rex session on this machine. */
export async function listPanes(exec: Exec): Promise<Pane[]> {
  const { sessions } = await json(exec, Sessions, ["ls"]);
  const perSession = await Promise.all(
    sessions.map(async (session) => {
      const [{ windows }, { blocks }] = await Promise.all([
        json(exec, Windows, ["window", "ls", "-s", session.session_id]),
        json(exec, Blocks, ["block", "ls", "-s", session.session_id]),
      ]);
      const tabs = new Map(windows.map((w) => [w.window_id, w.label ?? w.window_id]));
      const terminals = blocks.filter((b) => b.creator_name === TERMINAL_CREATOR);
      return Promise.all(
        terminals.map(async (block): Promise<Pane> => {
          const [process, status] = await Promise.all([
            blockCall(exec, ProcessResult, block.block_id, "process"),
            blockCall(exec, StatusResult, block.block_id, "program_status"),
          ]);
          return {
            session: session.label,
            tab: tabs.get(block.window_id ?? "") ?? "detached",
            block_id: block.block_id,
            label: block.label ?? null,
            program: programName(process?.foreground),
            cwd: process?.foreground?.cwd ?? null,
            agent: agentStatus(status?.records),
          };
        }),
      );
    }),
  );
  return perSession.flat();
}

/** A pane's screen and scrollback as plain text, with soft wraps joined. */
export function capturePane(exec: Exec, block: string): Promise<string> {
  return exec(["capture", "-b", block, "--trim", "--unwrap"]);
}
