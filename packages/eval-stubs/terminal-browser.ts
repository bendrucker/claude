import { record, unavailable } from "./calls";
import { capture } from "./page";

const argv = process.argv.slice(2);
await record("terminal-browser", argv);
const [first, second] = argv;

if (first === "open" && second !== undefined) {
  await capture(second);
  process.stdout.write(`terminal-browser: opened ${second}\n`);
  process.exit(0);
}
if (first === "ls") process.exit(0);
unavailable("terminal-browser", argv);
