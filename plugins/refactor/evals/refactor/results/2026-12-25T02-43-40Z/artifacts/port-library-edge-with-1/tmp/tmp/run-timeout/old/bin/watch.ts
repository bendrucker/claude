// watch <seconds> <cmd...>: rerun a health check every second until it passes or the
// deadline passes. Each attempt gets whatever time is left before the deadline.
import { run } from "../lib/run";

const [seconds, ...cmd] = process.argv.slice(2);
const deadline = Date.now() + Number(seconds) * 1000;
for (let attempt = 1; ; attempt++) {
  const { code, timedOut } = await run(cmd, { timeoutMs: Math.max(0, deadline - Date.now()) });
  if (timedOut) {
    console.log(`attempt ${attempt}: deadline passed`);
    process.exit(124);
  }
  if (code === 0) {
    console.log(`attempt ${attempt}: healthy`);
    process.exit(0);
  }
  console.log(`attempt ${attempt}: exit ${code}`);
  await Bun.sleep(1000);
}
