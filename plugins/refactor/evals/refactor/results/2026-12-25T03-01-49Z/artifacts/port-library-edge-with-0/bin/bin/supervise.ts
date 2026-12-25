// supervise <seconds> <cmd...>: run a batch job with a time limit. A job killed by something
// else (the OOM killer, an operator) is retried up to twice. A job that runs out of time is not.
import { run } from "../lib/run";

const [seconds, ...cmd] = process.argv.slice(2);
for (let attempt = 1; attempt <= 3; attempt++) {
  const { code, timedOut, stdout } = await run(cmd, { timeoutMs: Number(seconds) * 1000 });
  process.stdout.write(stdout);
  if (timedOut) {
    console.log(`supervise: gave up after ${seconds}s`);
    process.exit(124);
  }
  if (code === 137 && attempt < 3) {
    console.log("supervise: job was killed, retrying");
    continue;
  }
  process.exit(code);
}
