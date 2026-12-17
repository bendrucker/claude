import { z } from "zod";
import { ADAPTERS, claudeArgs } from "./agents";
import { backgroundId, detachedEnv } from "./mux";
import { DispatchError } from "./record";
import type { DispatchOptions, DispatchRecord, RexSession } from "./record";
import { requiredJson } from "./required";
import type { Pause, Runner } from "./runner";
import { classifyScreen, readBackgroundStatus, readProgramStatus } from "./status";
import type { Status } from "./status";

const SPLIT_RIGHT_COLUMNS = 160;
const POLL_MS = 1000;
const WORKTREE_LINE = /^dispatch worktree: (\S+)$/m;
const BRANCH_LINE = /^dispatch branch: (\S+)$/m;

export const RexCreated = z.object({ block_ids: z.array(z.string()).min(1) });
const RexSessionCreated = z.object({
  session_id: z.string(),
  initial_windows: z.array(RexCreated).min(1),
});

// For a session that does not exist yet, rex creates it with the tab as its first window.
export async function openTab(
  run: Runner,
  server: readonly string[],
  session: RexSession,
  title: string,
  flags: readonly string[],
  command: readonly string[],
  partial: DispatchRecord | null,
): Promise<string | null> {
  if (session.created) {
    const created = await requiredJson(
      run,
      [
        "rex",
        ...server,
        "session",
        "new",
        session.label,
        "--window",
        title,
        ...flags,
        "--json",
        "--",
        ...command,
      ],
      RexSessionCreated,
      partial,
    );
    session.id = created.session_id;
    return created.initial_windows[0]?.block_ids[0] ?? null;
  }
  const created = await requiredJson(
    run,
    [
      "rex",
      ...server,
      "window",
      "new",
      "-s",
      session.id ?? session.label,
      title,
      ...flags,
      "--focus=false",
      "--json",
      "--",
      ...command,
    ],
    RexCreated,
    partial,
  );
  return created.block_ids[0] ?? null;
}

export interface Context {
  run: Runner;
  pause: Pause;
  options: DispatchOptions;
  partial: DispatchRecord;
  path: string;
}

const BlockSize = z.object({ columns: z.number() });

// A block whose size cannot be read splits to the right, as Rex does by default.
async function splitDirection(run: Runner, block: string): Promise<"right" | "below"> {
  const result = await run(["rex", "block", "call", "-b", block, "size"]);
  if (result.code !== 0) {
    return "right";
  }
  let json: unknown;
  try {
    json = JSON.parse(result.stdout);
  } catch {
    // An older Rex without the size method prints prose.
    return "right";
  }
  const parsed = BlockSize.safeParse(json);
  if (!parsed.success) {
    return "right";
  }
  return parsed.data.columns >= SPLIT_RIGHT_COLUMNS ? "right" : "below";
}

export async function launchRex(ctx: Context): Promise<void> {
  const { options, partial } = ctx;
  const command = ADAPTERS[partial.agent].argv({
    name: partial.name,
    prompt: options.prompt,
    session: partial.session,
  });
  if (partial.rexSession != null) {
    partial.target = await openTab(
      ctx.run,
      [],
      partial.rexSession,
      partial.title,
      ["-c", ctx.path],
      command,
      partial,
    );
    return;
  }
  const created = await requiredJson(
    ctx.run,
    [
      "rex",
      "split",
      "-b",
      options.rexBlock ?? "",
      `--split=${await splitDirection(ctx.run, options.rexBlock ?? "")}`,
      "-c",
      ctx.path,
      "--label",
      partial.title,
      "--focus=false",
      "--json",
      "--",
      ...command,
    ],
    RexCreated,
    partial,
  );
  partial.target = created.block_ids[0] ?? null;
}

export const BARE_COMMAND =
  "Run dispatch-agent as the whole Bash command, with no cd, env prefix, pipe, chain, or loop, so its sandbox.excludedCommands entry applies. Issue one Bash call per dispatch. If it already was the whole command, the deployed settings lack dispatch-agent:* in excludedCommands.";

// Claude Code sets SANDBOX_RUNTIME in sandboxed commands only. The .git/worktrees
// probe misses a sandbox that grants the repository's .git, where the fetch
// then fails on SSH signing with no mention of the sandbox.
export function sandboxRefusal(env: Record<string, string | undefined>): string | null {
  return env.SANDBOX_RUNTIME === "1"
    ? `SANDBOX_RUNTIME is set, so this ran inside the Claude Code sandbox. ${BARE_COMMAND}`
    : null;
}

// The sandbox denies the jobs directory every background session writes.
const JOBS_DENIED = /EPERM[\s\S]*\.claude\/jobs|\.claude\/jobs[\s\S]*EPERM/;

export async function launchBackground(ctx: Context): Promise<void> {
  const { partial } = ctx;
  const started = await ctx.run(
    ["claude", "--bg", ...claudeArgs(partial.name, ctx.options.prompt)],
    {
      cwd: ctx.path,
      env: detachedEnv(process.env),
    },
  );
  if (started.code !== 0) {
    const message =
      started.stderr.trim() === "" ? `claude --bg exited ${started.code}` : started.stderr;
    throw new DispatchError(
      JOBS_DENIED.test(message)
        ? `claude --bg cannot write ~/.claude/jobs under the sandbox. ${BARE_COMMAND}\n${message}`
        : message,
      partial,
    );
  }
  partial.target = backgroundId(started.stdout);
}

// A background session has no screen until it prints, so its state comes from
// `claude agents`. A sandboxed listing comes back empty, and the last attempt
// falls back to the logs.
async function pollBackground(ctx: Context, last: boolean): Promise<Status> {
  const { run, partial } = ctx;
  const listed = await run(["claude", "agents", "--json", "--all", "--cwd", ctx.path]);
  const reported =
    listed.code === 0 ? readBackgroundStatus(listed.stdout, partial.target, partial.name) : null;
  if (reported != null && reported.status !== "unknown") {
    if (reported.kind != null) {
      partial.blockedKind = reported.kind;
    }
    if (reported.message != null) {
      partial.blockedMessage = reported.message;
    }
    return reported.status;
  }
  if (!last) {
    return "unknown";
  }
  return pollScreen(run, partial, ["claude", "logs", partial.target ?? partial.name]);
}

export async function pollScreen(
  run: Runner,
  partial: DispatchRecord,
  argv: readonly string[],
): Promise<Status> {
  const captured = await run(argv);
  if (captured.code !== 0) {
    return "unknown";
  }
  partial.path ??= WORKTREE_LINE.exec(captured.stdout)?.[1] ?? null;
  partial.branch = BRANCH_LINE.exec(captured.stdout)?.[1] ?? partial.branch;
  return classifyScreen(captured.stdout);
}

// Claude Code reports its state to Rex, which outlasts any screen pattern. The
// screen still shows what comes before the first report: the trust dialog, or
// the remote launcher's failure.
export async function pollRex(
  run: Runner,
  partial: DispatchRecord,
  server: readonly string[],
  last: boolean,
): Promise<Status> {
  const block = partial.target ?? "";
  const called = await run([
    "rex",
    ...server,
    "block",
    "call",
    "-b",
    block,
    "program_status",
    "{}",
  ]);
  const reported =
    called.code === 0 ? readProgramStatus(called.stdout, ADAPTERS[partial.agent].app) : null;
  if (reported != null) {
    if (reported.kind != null) {
      partial.blockedKind = reported.kind;
    }
    if (reported.message != null) {
      partial.blockedMessage = reported.message;
    }
    return reported.status;
  }
  const screen = await pollScreen(run, partial, [
    "rex",
    ...server,
    "capture",
    "-b",
    block,
    "--trim",
  ]);
  return last || screen === "blocked" || screen === "failed" ? screen : "unknown";
}

export async function awaitStatus(
  poll: (last: boolean) => Promise<Status>,
  pause: Pause,
  timeout: number,
): Promise<Status> {
  const attempt = async (left: number): Promise<Status> => {
    const status = await poll(left <= 1);
    if (status !== "unknown" || left <= 1) {
      return status;
    }
    await pause(POLL_MS);
    return attempt(left - 1);
  };
  return attempt(Math.ceil(timeout / POLL_MS));
}

export function localPoll(ctx: Context): (last: boolean) => Promise<Status> {
  const { run, partial } = ctx;
  if (partial.mux === "bg") {
    return (last) => pollBackground(ctx, last);
  }
  return (last) => pollRex(run, partial, [], last);
}
