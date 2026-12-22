export interface Result {
  /** Exit status, or 128 plus the signal number when a signal ended the child. */
  code: number;
  /** True when the run, including draining stdout, lasted at least `timeoutMs`. */
  timedOut: boolean;
  stdout: string;
}

/** Run a command to completion, killing it with SIGKILL once `timeoutMs` elapses. */
export async function run(argv: string[], opts: { timeoutMs?: number } = {}): Promise<Result> {
  const timeout = opts.timeoutMs === undefined ? undefined : toDelay(opts.timeoutMs);
  const started = performance.now();
  const proc = Bun.spawn(argv, { stdout: "pipe", stderr: "ignore", stdin: "ignore", timeout, killSignal: "SIGKILL" });
  const stdout = await new Response(proc.stdout).text();
  const code = await proc.exited;
  // Bun reports no timeout flag, and `signalCode` is the same for its kill and an outside SIGKILL.
  const timedOut = timeout !== undefined && performance.now() - started >= timeout;
  return { code, timedOut, stdout };
}

/**
 * Coerce to a delay the way `setTimeout` does. `Bun.spawn` would instead read 0 as no limit
 * and throw on negative, fractional, or NaN values, all of which callers can compute.
 */
function toDelay(ms: number): number {
  return ms >= 1 && ms <= 2 ** 31 - 1 ? Math.trunc(ms) : 1;
}
