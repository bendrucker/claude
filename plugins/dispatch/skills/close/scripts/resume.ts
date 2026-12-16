import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { z } from "zod";
import { backgroundId, detachedEnv } from "../../dispatch/scripts/dispatch";
import type { Runner } from "../../dispatch/scripts/dispatch";
import { appendDispatch } from "../../dispatch/scripts/ledger";
import type { ClosedRow } from "../../dispatch/scripts/ledger";
import { readBackgroundStatus } from "../../dispatch/scripts/status";
import type { Status } from "../../dispatch/scripts/status";
import { CloseError } from "./errors";
import { gitFacts } from "./git";
import { endedRow } from "./rows";
import type { Outcome } from "./rows";
import { trimmed } from "./text";

export interface ResumeDeps {
  run: Runner;
  env: Readonly<Record<string, string | undefined>>;
  cwd: string;
  stateDir: string;
  now: () => Date;
  wait: (ms: number) => Promise<void>;
  out: (line: string) => void;
  spawnDetached: (
    argv: readonly string[],
    cwd: string,
    logPath: string,
    env: Readonly<Record<string, string>>,
  ) => Promise<number>;
  alive: (pid: number) => boolean;
}

const EXIT_ATTEMPTS = 600;
const EXIT_INTERVAL_MS = 500;
const START_ATTEMPTS = 45;
const START_INTERVAL_MS = 2000;
const BACKGROUND_REFERENCE = resolve(import.meta.dirname, "..", "references", "background.md");
const RESUME_SCRIPT = join(import.meta.dirname, "close.ts");

// Claude Code kills its Bash tool's process tree on exit, so sh backgrounds the helper and exits, leaving it to launchd.
export async function spawnDetached(
  argv: readonly string[],
  cwd: string,
  logPath: string,
  env: Readonly<Record<string, string>>,
): Promise<number> {
  const launcher = Bun.spawn(
    ["sh", "-c", '"$@" >>"$0" 2>&1 </dev/null & echo $!', logPath, ...argv],
    {
      cwd,
      env: { ...process.env, ...env },
      detached: true,
      stdin: "ignore",
      stdout: "pipe",
      stderr: "pipe",
    },
  );
  const [stdout, stderr, code] = await Promise.all([
    new Response(launcher.stdout).text(),
    new Response(launcher.stderr).text(),
    launcher.exited,
  ]);
  const pid = processId(stdout.trim());
  if (code !== 0 || pid == null) {
    throw new CloseError(`could not start the resume helper: ${trimmed(stderr) ?? stdout.trim()}`);
  }
  return pid;
}

function hasCode(error: unknown, code: string): boolean {
  return error instanceof Error && "code" in error && error.code === code;
}

export function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return hasCode(error, "EPERM");
  }
}

export function kill(pid: number): void {
  try {
    process.kill(pid);
  } catch (error) {
    if (!hasCode(error, "ESRCH")) {
      throw error;
    }
  }
}

export function processId(value: string): number | null {
  const pid = Number(value);
  return /^\d+$/.test(value) && pid > 0 ? pid : null;
}

export function handoffPrompt(session: string, pr: string): string {
  return `You watch PR ${pr}, which session ${session} opened before its pane closed. Follow ${BACKGROUND_REFERENCE}.`;
}

export function watcherName(pr: string): string {
  const match = /\/([^/]+)\/(?:-\/merge_requests|pull)\/(\d+)/.exec(pr);
  return match == null ? "watch-pr" : `watch-${match[1]}-${match[2]}`;
}

export function resumerLog(stateDir: string, session: string): string {
  return join(stateDir, `close-resume-${session}.log`);
}

// The watcher starts once the foreground process exits, so two sessions never work the branch at once.
export function startResumer(
  deps: ResumeDeps,
  session: string,
  pr: string,
  cwd: string,
  env: Readonly<Record<string, string>> = {},
): Promise<number> {
  const pid = processId(deps.env.CLAUDE_PID ?? "");
  if (pid == null) {
    throw new CloseError(
      "CLAUDE_PID is not a process id, so the handoff cannot wait for this session to exit",
      2,
    );
  }
  // sh opens the log after it reports the helper's pid, so a missing directory would fail unseen.
  mkdirSync(deps.stateDir, { recursive: true });
  return deps.spawnDetached(
    [
      process.execPath,
      RESUME_SCRIPT,
      "resume",
      "--session",
      session,
      "--pr",
      pr,
      "--pid",
      `${pid}`,
    ],
    cwd,
    resumerLog(deps.stateDir, session),
    env,
  );
}

export interface EndedOptions {
  session: string;
  pr: string;
  outcome: Outcome;
}

export async function recordEnded(
  options: EndedOptions,
  deps: ResumeDeps,
  summary: string | null = null,
): Promise<ClosedRow> {
  const { session, pr, outcome } = options;
  const facts = await gitFacts(deps.run, deps.cwd);
  const row = endedRow(
    facts,
    { ts: deps.now().toISOString(), session, fork: session, pr, summary },
    outcome,
  );
  appendDispatch(row, deps.stateDir);
  return row;
}

async function awaitExit(
  deps: ResumeDeps,
  pid: number,
  attempts = EXIT_ATTEMPTS,
): Promise<boolean> {
  if (!deps.alive(pid)) {
    return true;
  }
  if (attempts <= 1) {
    return false;
  }
  await deps.wait(EXIT_INTERVAL_MS);
  return awaitExit(deps, pid, attempts - 1);
}

async function awaitStart(
  deps: ResumeDeps,
  id: string,
  attempts = START_ATTEMPTS,
): Promise<Status> {
  const listed = await deps.run(["claude", "agents", "--json", "--all"], { cwd: deps.cwd });
  const status =
    listed.code === 0
      ? (readBackgroundStatus(listed.stdout, id, "")?.status ?? "unknown")
      : "unknown";
  if (status !== "unknown" || attempts <= 1) {
    return status;
  }
  await deps.wait(START_INTERVAL_MS);
  return awaitStart(deps, id, attempts - 1);
}

const JobState = z.object({ detail: z.string() });

// `claude agents` reports only the state, and the job's state file holds why it failed.
export async function jobDetail(env: ResumeDeps["env"], id: string): Promise<string | null> {
  const path = join(env.CLAUDE_CONFIG_DIR ?? join(homedir(), ".claude"), "jobs", id, "state.json");
  try {
    return JobState.parse(await Bun.file(path).json()).detail;
  } catch {
    // A missing or unreadable state file leaves only the failed state to report.
    return null;
  }
}

export interface ResumeOptions {
  session: string;
  pr: string;
  pid: number;
}

export async function resumeSession(options: ResumeOptions, deps: ResumeDeps): Promise<string> {
  const { session, pr, pid } = options;
  const failed = async (problem: string): Promise<never> => {
    await recordEnded({ session, pr, outcome: "stopped" }, deps, `resume failed: ${problem}`);
    throw new CloseError(problem);
  };

  if (!(await awaitExit(deps, pid))) {
    return failed(`session process ${pid} was still running, so it was not resumed`);
  }
  // A session started in Code Mode cannot resume as a background job, so the watcher is a new session.
  const started = await deps.run(
    ["claude", "--bg", "--name", watcherName(pr), "--", handoffPrompt(session, pr)],
    { cwd: deps.cwd, env: detachedEnv(deps.env) },
  );
  if (started.code !== 0) {
    return failed(`claude --bg failed: ${trimmed(started.stderr) ?? started.stdout.trim()}`);
  }
  const fork = backgroundId(started.stdout);
  if (fork == null) {
    return failed(`claude --bg printed no background session id: ${started.stdout.trim()}`);
  }
  deps.out(started.stdout.trim());
  if ((await awaitStart(deps, fork)) === "failed") {
    return failed(
      `background session ${fork} failed: ${(await jobDetail(deps.env, fork)) ?? "no detail recorded"}`,
    );
  }
  return fork;
}
