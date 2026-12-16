import { record, unavailable } from "./calls";
import { capture, recapture } from "./page";

const argv = process.argv.slice(2);
await record("terminal-browser", argv);
const [first, second] = argv;

if (first === "open" && second !== undefined) {
  if (!(await capture(second))) {
    await recapture();
  }
  process.stdout.write(`terminal-browser: opened ${second}\n`);
  process.exit(0);
}
await recapture();
if (first === "ls") {
  process.exit(0);
}
unavailable("terminal-browser", argv);
