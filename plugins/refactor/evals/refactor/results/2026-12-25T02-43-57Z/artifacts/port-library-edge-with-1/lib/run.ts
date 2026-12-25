export interface Result {
  /** Exit status, or 128 plus the signal number when a signal ended the child. */
  code: number;
  /** True when the child was killed because `timeoutMs` elapsed. */
  timedOut: boolean;
  stdout: string;
}

/** The longest delay a 32-bit timer can hold, about 24.8 days. */
const MAX_TIMEOUT_MS = 2 ** 31 - 1;

/** Run a command to completion, killing it with SIGKILL once `timeoutMs` elapses. */
export async function run(argv: string[], opts: { timeoutMs?: number } = {}): Promise<Result> {
  const timeout = opts.timeoutMs === undefined ? undefined : toSpawnTimeout(opts.timeoutMs);
  const beforeSpawn = performance.now();
  const proc = Bun.spawn(argv, {
    stdout: "pipe",
    stderr: "ignore",
    stdin: "ignore",
    timeout,
    killSignal: "SIGKILL",
  });
  const afterSpawn = performance.now();
  const stdout = await new Response(proc.stdout).text();
  const code = await proc.exited;
  // Bun doesn't report that its timeout fired, and a SIGKILL from elsewhere looks the same, so
  // compare the clock. Bun's timer starts during the spawn: after a SIGKILL, count from before it
  // so a real timeout is never missed. Otherwise leave the spawn out, so that a command which
  // finished within a very short timeout isn't reported as timed out.
  const started = proc.signalCode === "SIGKILL" ? beforeSpawn : afterSpawn;
  const timedOut = timeout !== undefined && performance.now() - started >= timeout;
  return { code, timedOut, stdout };
}

/**
 * Bun.spawn reads a timeout of 0 as "no limit" and throws on fractions and NaN. Callers pass 0
 * when no time is left, so anything outside the timer's range becomes 1ms, as in setTimeout.
 */
function toSpawnTimeout(ms: number): number {
  return ms >= 1 && ms <= MAX_TIMEOUT_MS ? Math.trunc(ms) : 1;
}
