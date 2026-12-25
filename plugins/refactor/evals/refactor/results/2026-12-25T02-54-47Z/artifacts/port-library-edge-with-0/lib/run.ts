export interface Result {
  /** Exit status, or 128 plus the signal number when a signal ended the child. */
  code: number;
  /** True when the child was killed because `timeoutMs` elapsed. */
  timedOut: boolean;
  stdout: string;
}

/** Longest delay `setTimeout` accepts. */
const MAX_TIMEOUT_MS = 2 ** 31 - 1;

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
  // Bun doesn't report whether its timeout or something else (the OOM killer, an operator) sent
  // the SIGKILL, so go by the clock.
  const timedOut = timeout !== undefined && performance.now() - started >= timeout;
  return { code, timedOut, stdout };
}

/**
 * Bun.spawn reads a timeout of 0 as "no limit" and throws on fractions. Follow `setTimeout`
 * instead: drop the fraction, and use 1ms for anything outside its range.
 */
function spawnTimeout(ms: number): number {
  return ms >= 1 && ms <= MAX_TIMEOUT_MS ? Math.trunc(ms) : 1;
}
