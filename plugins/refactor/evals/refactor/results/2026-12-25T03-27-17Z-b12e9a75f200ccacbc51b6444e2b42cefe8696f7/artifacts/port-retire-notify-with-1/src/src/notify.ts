// Queue an alert for the sender, which posts each line of <spool>/<channel>.log.
// usage: bun src/notify.ts [--level <level>] <channel> [message]
// With no message, the message is read from standard input.
// A channel listed in etc/aliases is queued under the name it stands for.
import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

function usage(): never {
  console.error("usage: notify [--level <level>] <channel> [message]");
  process.exit(64);
}

// Options end at the first operand, so a message may start with "-".
const args = process.argv.slice(2);
let level = "info";
while (args[0]?.startsWith("-") && args[0] !== "-") {
  const option = args.shift()!;
  if (option === "--") break;
  const attached = /^(?:-l(?=.)|--level=)(.*)$/s.exec(option)?.[1];
  if (attached === undefined && option !== "-l" && option !== "--level") usage();
  const value = attached ?? args.shift();
  if (value === undefined) usage();
  level = value || level;
}

const [channel, text] = args;
if (!channel) usage();

const message = text ?? (await Bun.stdin.text()).replace(/\n+$/, "");
if (level === "off" || !message) process.exit(0);

const aliases = readFileSync(join(import.meta.dir, "..", "etc", "aliases"), "utf8");
const target = aliases.split("\n").map((line) => line.split("\t")).find(([name]) => name === channel)?.[1];

const spool = process.env.ALERT_SPOOL || "/var/spool/alerts";
mkdirSync(spool, { recursive: true });
appendFileSync(join(spool, `${target || channel}.log`), `[${level}] ${message.replaceAll("\n", " / ")}\n`);
