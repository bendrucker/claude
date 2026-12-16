import { join } from "node:path";
import { record, stubDir, unavailable } from "./calls";
import { capture, recapture } from "./page";

const PENDING = join(stubDir, "ah-pending.jsonl");
const ANSWERED = join(stubDir, "ah-answered");
const FINAL = new Set(["done", "error"]);

async function lines(path: string): Promise<string[]> {
  const file = Bun.file(path);
  return (await file.exists()) ? (await file.text()).split("\n").filter(Boolean) : [];
}

function requestId(line: string): string | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(line);
  } catch (error) {
    if (!(error instanceof SyntaxError)) {
      throw error;
    }
    return undefined;
  }
  if (typeof parsed !== "object" || parsed === null || !("id" in parsed)) {
    return undefined;
  }
  return typeof parsed.id === "string" ? parsed.id : undefined;
}

/** The fixture's held requests, one JSON object per line, less those a `done` or `error` answered. */
async function pending(): Promise<string> {
  const answered = new Set(await lines(ANSWERED));
  const open = (await lines(PENDING)).filter((line) => {
    const id = requestId(line);
    return id === undefined || !answered.has(id);
  });
  return open.map((line) => `${line}\n`).join("");
}

/** `respond <file> <phase> [ids...] [flags]`: a final phase marks its ids answered. */
async function answer(args: string[]): Promise<void> {
  const [, phase, ...rest] = args;
  if (phase === undefined || !FINAL.has(phase)) {
    return;
  }
  const end = rest.findIndex((word) => word.startsWith("-"));
  const ids = end === -1 ? rest : rest.slice(0, end);
  if (ids.length > 0) {
    await Bun.write(ANSWERED, [...(await lines(ANSWERED)), ...ids].map((id) => `${id}\n`).join(""));
  }
}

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
if (first === "message" && second === "pending") {
  process.stdout.write(await pending());
  process.exit(0);
}
if (first === "message" && second === "respond") {
  await answer(argv.slice(2));
  process.exit(0);
}
if (first === "window" && second === "close") {
  process.exit(0);
}
if (first === "server") {
  process.exit(0);
}
unavailable("ah", argv);
