export interface Result {
  /** Exit status, or 128 plus the signal number when a signal ended the child. */
  code: number;
  /** True when the child was killed because `timeoutMs` elapsed. */
  timedOut: boolean;
  stdout: string;
}

/** Run a command to completion, killing it with SIGKILL once `timeoutMs` elapses. */
export async function run(argv: string[], opts: { timeoutMs?: number } = {}): Promise<Result> {
  const { timeoutMs } = opts;
  const started = performance.now();
  const proc = Bun.spawn(argv, {
    stdout: "pipe",
    stderr: "ignore",
    stdin: "ignore",
    // Bun treats `timeout: 0` as "no timeout", so a zero budget is handled below.
    timeout: timeoutMs === undefined || timeoutMs <= 0 ? undefined : timeoutMs,
    killSignal: "SIGKILL",
  });
  // No time left (bin/watch.ts passes 0 once its deadline passes): kill at once, before a fast
  // command can finish, or the caller never sees `timedOut` and keeps retrying.
  if (timeoutMs !== undefined && timeoutMs <= 0) proc.kill("SIGKILL");
  const stdout = await new Response(proc.stdout).text();
  const code = await proc.exited;
  // Bun doesn't report whether its timeout fired, and a timeout kill looks the same as an
  // external SIGKILL (OOM killer, operator). Only a SIGKILL at or past the deadline counts.
  const timedOut =
    timeoutMs !== undefined && proc.signalCode === "SIGKILL" && performance.now() - started >= timeoutMs;
  return { code, timedOut, stdout };
}
