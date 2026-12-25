export interface Result {
  /** Exit status, or 128 plus the signal number when a signal ended the child. */
  code: number;
  /** True when the child was killed because `timeoutMs` elapsed. */
  timedOut: boolean;
  stdout: string;
}

// Longest delay setTimeout accepts; it runs anything longer after 1ms.
const MAX_TIMEOUT_MS = 2 ** 31 - 1;

/**
 * Bun.spawn reads a timeout of 0 as "no limit" and throws on fractions and NaN. Callers pass the
 * time left before a deadline, so 0 has to mean "already out of time". Anything outside the range
 * setTimeout accepts becomes 1ms, as setTimeout does.
 */
function spawnTimeout(ms: number): number {
  return ms >= 1 && ms <= MAX_TIMEOUT_MS ? Math.trunc(ms) : 1;
}

/** Run a command to completion, killing it with SIGKILL once `timeoutMs` elapses. */
export async function run(argv: string[], opts: { timeoutMs?: number } = {}): Promise<Result> {
  const timeout = opts.timeoutMs === undefined ? undefined : spawnTimeout(opts.timeoutMs);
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
  // Bun doesn't report whether its timeout or someone else (the OOM killer, an operator) sent the
  // SIGKILL, so tell them apart by the clock.
  const timedOut = timeout !== undefined && performance.now() - started >= timeout;
  return { code, timedOut, stdout };
}
