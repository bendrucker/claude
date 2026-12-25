export interface Result {
  /** Exit status, or 128 plus the signal number when a signal ended the child. */
  code: number;
  /** True when `timeoutMs` elapsed before the child exited and its stdout closed. */
  timedOut: boolean;
  stdout: string;
}

/** Run a command to completion, killing it with SIGKILL once `timeoutMs` elapses. */
export async function run(argv: string[], opts: { timeoutMs?: number } = {}): Promise<Result> {
  // Bun reads 0 as "no limit" and rejects negatives, fractions and NaN. Clamp as setTimeout does:
  // whole milliseconds, and anything outside 1..2^31-1 becomes 1.
  const ms = opts.timeoutMs;
  const timeout = ms === undefined ? undefined : ms >= 1 && ms <= 2 ** 31 - 1 ? Math.trunc(ms) : 1;
  const started = performance.now();
  const proc = Bun.spawn(argv, { stdout: "pipe", stderr: "ignore", stdin: "ignore", timeout, killSignal: "SIGKILL" });
  const stdout = await new Response(proc.stdout).text();
  const code = await proc.exited;
  // Bun doesn't report whether its timeout fired, and an outside SIGKILL looks the same, so check the clock.
  const timedOut = timeout !== undefined && performance.now() - started >= timeout;
  return { code, timedOut, stdout };
}
