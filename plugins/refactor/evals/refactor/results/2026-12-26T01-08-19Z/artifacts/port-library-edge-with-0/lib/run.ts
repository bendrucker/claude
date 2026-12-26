export interface Result {
  /** Exit status, or 128 plus the signal number when a signal ended the child. */
  code: number;
  /** True when the child was killed because `timeoutMs` elapsed. */
  timedOut: boolean;
  stdout: string;
}

/** Run a command to completion, killing it with SIGKILL once `timeoutMs` elapses. */
export async function run(argv: string[], opts: { timeoutMs?: number } = {}): Promise<Result> {
  const timeout = opts.timeoutMs === undefined ? undefined : toSpawnTimeout(opts.timeoutMs);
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
  // Bun doesn't report whether its timeout fired, and a SIGKILL from elsewhere (the OOM killer)
  // looks identical, so tell them apart by elapsed time.
  const timedOut = timeout !== undefined && performance.now() - started >= timeout;
  return { code, timedOut, stdout };
}

/**
 * Bun.spawn treats a timeout of 0 as no limit and throws on fractions and NaN. Callers pass all
 * three (`watch` passes 0 once its deadline is reached), so convert the way setTimeout does:
 * drop the fraction, and use 1ms for anything outside 1 to 2^31-1.
 */
function toSpawnTimeout(ms: number): number {
  return ms >= 1 && ms <= 2 ** 31 - 1 ? Math.trunc(ms) : 1;
}
