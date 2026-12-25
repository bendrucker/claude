export interface Result {
  /** Exit status, or 128 plus the signal number when a signal ended the child. */
  code: number;
  /** True when the child was killed because `timeoutMs` elapsed. */
  timedOut: boolean;
  stdout: string;
}

/** Run a command to completion, killing it with SIGKILL once `timeoutMs` elapses. */
export async function run(argv: string[], opts: { timeoutMs?: number } = {}): Promise<Result> {
  // Bun reads a timeout of 0 as "no limit" and throws on negative, fractional or NaN values,
  // so coerce the way setTimeout does: anything out of range becomes 1ms.
  const ms = opts.timeoutMs;
  const timeout = ms === undefined ? undefined : ms >= 1 && ms <= 2 ** 31 - 1 ? Math.trunc(ms) : 1;
  const started = performance.now();
  const proc = Bun.spawn(argv, { stdout: "pipe", stderr: "ignore", stdin: "ignore", timeout, killSignal: "SIGKILL" });
  const stdout = await new Response(proc.stdout).text();
  const code = await proc.exited;
  // Bun does not say whether its timeout fired, and an outside SIGKILL looks the same.
  const timedOut = timeout !== undefined && performance.now() - started >= timeout;
  return { code, timedOut, stdout };
}
