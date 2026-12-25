export interface Result {
  /** Exit status, or 128 plus the signal number when a signal ended the child. */
  code: number;
  /** True when the child was killed because `timeoutMs` elapsed. */
  timedOut: boolean;
  stdout: string;
}

/** Longest delay `setTimeout` accepts; `Bun.spawn` misbehaves past it too. */
const MAX_TIMEOUT_MS = 2 ** 31 - 1;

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
  // Bun doesn't report that its timeout fired, and exit code 137 alone could be the OOM killer or
  // an operator, so go by whether the time limit had passed.
  const timedOut = timeout !== undefined && performance.now() - started >= timeout;
  return { code, timedOut, stdout };
}

/**
 * `Bun.spawn` reads a timeout of 0 as "no limit" and throws on fractions, negatives and NaN.
 * Follow `setTimeout` instead: drop the fraction, and treat anything out of range as 1ms.
 */
function toSpawnTimeout(ms: number): number {
  return ms >= 1 && ms <= MAX_TIMEOUT_MS ? Math.trunc(ms) : 1;
}
