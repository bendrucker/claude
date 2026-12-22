export interface Result {
  /** Exit status, or 128 plus the signal number when a signal ended the child. */
  code: number;
  /** True when the child was killed because `timeoutMs` elapsed. */
  timedOut: boolean;
  stdout: string;
}

/** Run a command to completion, killing it with SIGKILL once `timeoutMs` elapses. */
export async function run(argv: string[], opts: { timeoutMs?: number } = {}): Promise<Result> {
  const { timeoutMs } = opts;
  const start = performance.now();
  const proc = Bun.spawn(argv, {
    stdout: "pipe",
    stderr: "ignore",
    stdin: "ignore",
    killSignal: "SIGKILL",
    // Bun treats 0 as "no timeout"; the old timer fired after ~1ms, so clamp to 1.
    // Number.isNaN: the old setTimeout also fired after ~1ms for NaN.
    timeout: timeoutMs === undefined ? undefined : Math.max(1, Number.isNaN(timeoutMs) ? 0 : timeoutMs),
  });
  const stdout = await new Response(proc.stdout).text();
  const code = await proc.exited;
  // Bun reports no timeout flag; a SIGKILL after the deadline is ours, not an outside kill.
  const timedOut =
    timeoutMs !== undefined && proc.signalCode === "SIGKILL" && performance.now() - start >= Math.max(1, timeoutMs || 0) - 1;
  return { code, timedOut, stdout };
}
