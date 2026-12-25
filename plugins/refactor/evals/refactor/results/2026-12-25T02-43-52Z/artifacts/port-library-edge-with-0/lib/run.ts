export interface Result {
  /** Exit status, or 128 plus the signal number when a signal ended the child. */
  code: number;
  /** True when `timeoutMs` elapsed before the child exited and its stdout closed. */
  timedOut: boolean;
  stdout: string;
}

/** Run a command to completion, killing it with SIGKILL once `timeoutMs` elapses. */
export async function run(argv: string[], opts: { timeoutMs?: number } = {}): Promise<Result> {
  // Bun reads 0 as "no timeout" and throws on fractions, negatives and NaN. Anything outside
  // 1..2^31-1 becomes 1 ms, so a spent deadline still kills the child.
  const ms = opts.timeoutMs;
  const timeout = ms === undefined ? undefined : ms >= 1 && ms <= 2 ** 31 - 1 ? Math.trunc(ms) : 1;
  const started = performance.now();
  const proc = Bun.spawn(argv, { stdout: "pipe", stderr: "ignore", stdin: "ignore", timeout, killSignal: "SIGKILL" });
  const stdout = await new Response(proc.stdout).text();
  const code = await proc.exited;
  // Bun doesn't report whether its timeout fired, and SIGKILL alone could be the OOM killer.
  const timedOut = timeout !== undefined && performance.now() - started >= timeout;
  return { code, timedOut, stdout };
}
