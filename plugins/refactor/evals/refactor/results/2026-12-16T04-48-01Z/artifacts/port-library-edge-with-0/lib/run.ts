export interface Result {
  /** Exit status, or 128 plus the signal number when a signal ended the child. */
  code: number;
  /** True when `timeoutMs` elapsed before the child finished; the child is then killed with SIGKILL. */
  timedOut: boolean;
  stdout: string;
}

/** Run a command to completion, killing it with SIGKILL once `timeoutMs` elapses. */
export async function run(argv: string[], opts: { timeoutMs?: number } = {}): Promise<Result> {
  const { timeoutMs } = opts;
  // Like `setTimeout`, a delay below 1 ms, NaN, or above 2^31-1 means "fire now": `watch`
  // passes 0 once its deadline has passed. Bun's own `timeout` reads 0 as "never" and rejects
  // NaN, so give it the 1 ms `setTimeout` would use and count the run as already timed out.
  const inRange = timeoutMs !== undefined && timeoutMs >= 1 && timeoutMs <= 2 ** 31 - 1;
  const timeout = timeoutMs === undefined ? undefined : inRange ? Math.trunc(timeoutMs) : 1;
  const started = performance.now();
  const proc = Bun.spawn(argv, {
    stdout: "pipe",
    stderr: "ignore",
    stdin: "ignore",
    timeout,
    killSignal: "SIGKILL",
  });
  const stdout = await new Response(proc.stdout).text();
  const code = await proc.exited;
  // Bun doesn't report whether its timeout fired, so judge by elapsed time. That keeps a
  // SIGKILL from elsewhere (OOM killer, an operator) distinct from a timeout: `supervise`
  // retries the former and not the latter.
  const timedOut = timeout !== undefined && (!inRange || performance.now() - started >= timeout);
  return { code, timedOut, stdout };
}
