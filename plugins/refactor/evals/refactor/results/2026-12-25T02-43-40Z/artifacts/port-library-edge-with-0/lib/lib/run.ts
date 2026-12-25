export interface Result {
  /** Exit status, or 128 plus the signal number when a signal ended the child. */
  code: number;
  /** True when `timeoutMs` elapsed before the child exited and its stdout closed. */
  timedOut: boolean;
  stdout: string;
}

/** Run a command to completion, killing it with SIGKILL once `timeoutMs` elapses. */
export async function run(argv: string[], opts: { timeoutMs?: number } = {}): Promise<Result> {
  const timeout = opts.timeoutMs === undefined ? undefined : timerDelay(opts.timeoutMs);
  const started = performance.now();
  const proc = Bun.spawn(argv, { stdout: "pipe", stderr: "ignore", stdin: "ignore", timeout, killSignal: "SIGKILL" });
  const stdout = await new Response(proc.stdout).text();
  const code = await proc.exited;
  // Bun does not report whether its timeout fired, and `signalCode` alone can't tell it from an outside kill.
  const timedOut = timeout !== undefined && performance.now() - started >= timeout;
  return { code, timedOut, stdout };
}

/**
 * Coerce `ms` the way `setTimeout` does. `Bun.spawn` reads 0 as no timeout and throws on
 * negative, fractional, or NaN values, all of which callers can pass.
 */
function timerDelay(ms: number): number {
  return ms >= 1 && ms <= 2 ** 31 - 1 ? Math.trunc(ms) : 1;
}
