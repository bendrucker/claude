export interface Result {
  /** Exit status, or 128 plus the signal number when a signal ended the child. */
  code: number;
  /** True when the child was killed because `timeoutMs` elapsed. */
  timedOut: boolean;
  stdout: string;
}

/** Run a command to completion, killing it with SIGKILL once `timeoutMs` elapses. */
export async function run(argv: string[], opts: { timeoutMs?: number } = {}): Promise<Result> {
  // Bun.spawn reads 0 as "no limit" and throws on negatives, NaN and fractions. Anything outside
  // 1..2^31-1 expires after 1ms, as it would with setTimeout.
  const t = opts.timeoutMs;
  const timeout = t === undefined ? undefined : t >= 1 && t < 2 ** 31 ? Math.trunc(t) : 1;
  const started = performance.now();
  const proc = Bun.spawn(argv, { stdout: "pipe", stderr: "ignore", stdin: "ignore", timeout, killSignal: "SIGKILL" });
  const stdout = await new Response(proc.stdout).text();
  const code = await proc.exited;
  // Bun doesn't say whether its timeout fired, and an outside SIGKILL looks the same, so use the clock.
  const timedOut = timeout !== undefined && performance.now() - started >= timeout;
  return { code, timedOut, stdout };
}
