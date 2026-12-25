// Queue an alert for the sender, which posts each line of <spool>/<channel>.log.
// usage: bun src/notify.ts [-l|--level <level>] <channel> [message]
// With no message, the message is read from standard input.
// Level "off" and empty messages queue nothing. Channel aliases are listed in etc/aliases.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

function usage(code: number): never {
  console.error("usage: notify [--level <level>] <channel> [message]");
  process.exit(code);
}

// Options end at the channel, so a message may start with "-".
const args = process.argv.slice(2);
let level = "info";
while (args[0]?.startsWith("-") && args[0] !== "-") {
  const option = args.shift()!;
  if (option === "--") break;
  const match = /^(?:-l|--level(?:=|$))(.*)$/s.exec(option);
  if (!match) usage(64);
  const value = match[1] || (option.endsWith("=") ? "" : args.shift());
  if (value === undefined) usage(64);
  level = value || level;
}
const [channel, text] = args;
if (!channel) usage(1);

// Return the channel an alias stands for, or the name itself.
function resolve(name: string): string {
  const file = join(import.meta.dir, "../etc/aliases");
  const lines = existsSync(file) ? readFileSync(file, "utf8").split("\n") : [];
  const target = lines.map((line) => line.split("\t")).find(([alias]) => alias === name)?.[1];
  return target || name;
}

const message = text ?? (await Bun.stdin.text()).replace(/\n+$/, "");
if (level === "off" || !message) process.exit(0);

const spool = process.env.ALERT_SPOOL || "/var/spool/alerts";
mkdirSync(spool, { recursive: true });
appendFileSync(join(spool, `${resolve(channel)}.log`), `[${level}] ${message.replaceAll("\n", " / ")}\n`);
