export interface Result {
  /** Exit status, or 128 plus the signal number when a signal ended the child. */
  code: number;
  /** True when the child was killed because `timeoutMs` elapsed. */
  timedOut: boolean;
  stdout: string;
}

/** Run a command to completion, killing it with SIGKILL once `timeoutMs` elapses. */
export async function run(argv: string[], opts: { timeoutMs?: number } = {}): Promise<Result> {
  // Bun rejects fractions, negatives and NaN, and reads 0 as "no limit". Normalize the way
  // setTimeout does, so that `watch` passing 0 at its deadline still kills the child.
  let timeout: number | undefined;
  if (opts.timeoutMs !== undefined) {
    const ms = Math.trunc(opts.timeoutMs);
    timeout = ms >= 1 && ms <= 2 ** 31 - 1 ? ms : 1;
  }
  const started = performance.now();
  const proc = Bun.spawn(argv, { stdout: "pipe", stderr: "ignore", stdin: "ignore", timeout, killSignal: "SIGKILL" });
  const stdout = await new Response(proc.stdout).text();
  const code = await proc.exited;
  // Bun does not report whether its timer fired, so compare the elapsed time with the limit.
  const timedOut = timeout !== undefined && performance.now() - started >= timeout;
  return { code, timedOut, stdout };
}
