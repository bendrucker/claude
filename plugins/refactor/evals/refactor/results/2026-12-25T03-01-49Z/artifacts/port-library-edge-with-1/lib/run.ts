export interface Result {
  /** Exit status, or 128 plus the signal number when a signal ended the child. */
  code: number;
  /** True when the command, including reading its stdout, took at least `timeoutMs`. */
  timedOut: boolean;
  stdout: string;
}

/** Run a command to completion, killing it with SIGKILL once `timeoutMs` elapses. */
export async function run(argv: string[], opts: { timeoutMs?: number } = {}): Promise<Result> {
  const ms = opts.timeoutMs;
  // Bun.spawn treats 0 as "no timeout" and throws on fractions, negatives and NaN.
  // Anything outside setTimeout's range means 1ms, as it would for a timer.
  const timeout = ms === undefined ? undefined : ms >= 1 && ms < 2 ** 31 ? Math.trunc(ms) : 1;
  const started = performance.now();
  const proc = Bun.spawn(argv, { stdout: "pipe", stderr: "ignore", stdin: "ignore", timeout, killSignal: "SIGKILL" });
  const stdout = await new Response(proc.stdout).text();
  const code = await proc.exited;
  // Elapsed time, not signalCode: an outside SIGKILL is not a timeout, and a command can
  // exit in time while a background child holds stdout open past the limit.
  const timedOut = timeout !== undefined && performance.now() - started >= timeout;
  return { code, timedOut, stdout };
}
