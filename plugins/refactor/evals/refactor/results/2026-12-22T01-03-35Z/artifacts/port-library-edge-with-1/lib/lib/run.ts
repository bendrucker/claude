export interface Result {
  /** Exit status, or 128 plus the signal number when a signal ended the child. */
  code: number;
  /** True when the child was killed because `timeoutMs` elapsed. */
  timedOut: boolean;
  stdout: string;
}

/** Run a command to completion, killing it with SIGKILL once `timeoutMs` elapses. */
export async function run(argv: string[], opts: { timeoutMs?: number } = {}): Promise<Result> {
  // setTimeout ran any delay outside 1..2^31-1 (NaN included) after 1 ms. Bun.spawn instead
  // throws on some of those and treats 0 as no limit. It also rejects fractions.
  const ms = opts.timeoutMs;
  const timeout = ms === undefined ? undefined : ms >= 1 && ms < 2 ** 31 ? Math.trunc(ms) : 1;
  const proc = Bun.spawn(argv, {
    stdout: "pipe",
    stderr: "ignore",
    stdin: "ignore",
    timeout,
    killSignal: "SIGKILL",
  });
  const spawned = performance.now();
  const stdout = await new Response(proc.stdout).text();
  const code = await proc.exited;
  // Bun has no "timed out" flag. Elapsed time also covers a child that exited in time but
  // left a background process holding stdout open past the limit.
  const timedOut = timeout !== undefined && performance.now() - spawned >= timeout;
  return { code, timedOut, stdout };
}
