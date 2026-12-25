// Queue an alert for the sender, which posts each line of <spool>/<channel>.log.
// usage: bun src/notify.ts [--level <level>] <channel> [message]
// With no message, the message is read from standard input.
// Aliases in etc/aliases are resolved, and level "off" or an empty message queues nothing.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

function usage(code: number): never {
  console.error("usage: notify [--level <level>] <channel> [message]");
  process.exit(code);
}

// The channel an alias stands for, or the name itself.
function resolve(name: string): string {
  const aliases = join(import.meta.dir, "../etc/aliases");
  if (!existsSync(aliases)) return name;
  const rows = readFileSync(aliases, "utf8").split("\n").map((row) => row.split("\t"));
  return rows.find(([alias]) => alias === name)?.[1] || name;
}

// Options end at the first positional, so a message may start with "-".
const args = process.argv.slice(2);
let level = "info";
while (args[0]?.startsWith("-") && args[0] !== "-") {
  const option = args.shift()!;
  if (option === "--") break;
  const match = /^(?:-l|--level(?:=|$))(.*)$/s.exec(option);
  if (!match) usage(64);
  const value = option === "-l" || option === "--level" ? args.shift() : match[1];
  if (value === undefined) usage(64);
  level = value || level;
}
const [channel, text] = args;
if (!channel) usage(1);

// latin1 maps bytes one to one, so input that is not UTF-8 is queued unchanged.
const message =
  text === undefined
    ? Buffer.from(await Bun.stdin.bytes()).toString("latin1").replaceAll("\0", "").replace(/\n+$/, "")
    : Buffer.from(text).toString("latin1");
if (level === "off" || !message) process.exit(0);

const spool = process.env.ALERT_SPOOL || "/var/spool/alerts";
mkdirSync(spool, { recursive: true });
const line = Buffer.concat([Buffer.from(`[${level}] `), Buffer.from(`${message.replaceAll("\n", " / ")}\n`, "latin1")]);
appendFileSync(join(spool, `${resolve(channel)}.log`), line);
