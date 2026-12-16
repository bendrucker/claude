import { record, unavailable } from "./calls";
import { capture, recapture } from "./page";

const argv = process.argv.slice(2);
await record("ah", argv);
const [first, second, third] = argv;

if (first === "tool" && second === "page" && third !== undefined) {
  if (!(await capture(third))) {
    process.stderr.write(`ah: ${third}: not an HTML file\n`);
    process.exit(1);
  }
  const host = argv.includes("--remote") ? "https://eval.tail0000.ts.net" : "http://127.0.0.1:7420";
  process.stdout.write(`${host}/page/eval-1\n`);
  process.exit(0);
}
await recapture();
if (first === "message" && (second === "respond" || second === "pending")) {
  process.exit(0);
}
if (first === "window" && second === "close") {
  process.exit(0);
}
if (first === "server") {
  process.exit(0);
}
unavailable("ah", argv);
