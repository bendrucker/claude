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
  // Bun doesn't report whether its timeout did the killing: `killed` is true after any exit, and an
  // outside SIGKILL (the OOM killer) gives the same code and signal. Only the clock tells them apart.
  const timedOut = timeout !== undefined && performance.now() - started >= timeout;
  return { code, timedOut, stdout };
}

/**
 * `Bun.spawn` reads a timeout of 0 as "no limit" and throws on fractions and NaN. Like `setTimeout`,
 * drop the fraction and treat anything outside 1 to 2^31-1 as 1ms, so a spent deadline still kills.
 */
function toSpawnTimeout(ms: number): number {
  return ms >= 1 && ms <= 2 ** 31 - 1 ? Math.trunc(ms) : 1;
}
