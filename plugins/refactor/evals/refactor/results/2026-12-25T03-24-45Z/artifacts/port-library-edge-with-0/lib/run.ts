export interface Result {
  /** Exit status, or 128 plus the signal number when a signal ended the child. */
  code: number;
  /** True when the child was killed because `timeoutMs` elapsed. */
  timedOut: boolean;
  stdout: string;
}

/** Run a command to completion, killing it with SIGKILL once `timeoutMs` elapses. */
export async function run(argv: string[], opts: { timeoutMs?: number } = {}): Promise<Result> {
  // setTimeout's rules, which callers rely on: whole milliseconds, and 1 for anything outside
  // [1, 2^31 - 1]. Bun.spawn would read 0 as "no limit" and throw on fractions or NaN.
  const ms = opts.timeoutMs;
  const timeout = ms === undefined ? undefined : ms >= 1 && ms < 2 ** 31 ? Math.trunc(ms) : 1;
  const started = performance.now();
  const proc = Bun.spawn(argv, { stdout: "pipe", stderr: "ignore", stdin: "ignore", timeout, killSignal: "SIGKILL" });
  const stdout = await new Response(proc.stdout).text();
  const code = await proc.exited;
  // Judged by the clock, not the signal: an outside SIGKILL looks the same as ours, and a
  // background process can hold stdout open past the deadline after the command has exited.
  const timedOut = timeout !== undefined && performance.now() - started >= timeout;
  return { code, timedOut, stdout };
}
