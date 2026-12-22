export interface Result {
  /** Exit status, or 128 plus the signal number when a signal ended the child. */
  code: number;
  /** True when the child was killed because `timeoutMs` elapsed. */
  timedOut: boolean;
  stdout: string;
}

/** Run a command to completion, killing it with SIGKILL once `timeoutMs` elapses. */
export async function run(argv: string[], opts: { timeoutMs?: number } = {}): Promise<Result> {
  const proc = Bun.spawn(argv, {
    stdout: "pipe",
    stderr: "ignore",
    stdin: "ignore",
    timeout: opts.timeoutMs,
    killSignal: "SIGKILL",
  });
  const stdout = await new Response(proc.stdout).text();
  const code = await proc.exited;
  // Bun reports no separate timeout flag; with a timeout set, SIGKILL is our own kill.
  const timedOut = opts.timeoutMs !== undefined && proc.signalCode === "SIGKILL";
  return { code, timedOut, stdout };
}
