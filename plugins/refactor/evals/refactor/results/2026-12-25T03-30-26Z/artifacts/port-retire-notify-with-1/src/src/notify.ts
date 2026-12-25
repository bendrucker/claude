// Queue an alert for the sender, which posts each line of <spool>/<channel>.log.
// usage: bun src/notify.ts [--level <level>] <channel> [message]
// With no message, the message is read from standard input.
// An empty level means info. Level "off" and empty messages queue nothing.
import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { level: { type: "string", short: "l" } },
});
const [channel, text] = positionals;
if (!channel) {
  console.error("usage: notify [--level <level>] <channel> [message]");
  process.exit(64);
}

// The channel an alias in etc/aliases (alias<TAB>channel) stands for, or the name itself.
const resolve = (name: string) => {
  const aliases = readFileSync(join(import.meta.dir, "../etc/aliases"), "utf8");
  const entry = aliases.split("\n").map((line) => line.split("\t")).find(([alias]) => alias === name);
  return entry?.[1] || name;
};

const spool = process.env.ALERT_SPOOL || "/var/spool/alerts";
const level = values.level || "info";
const message = text ?? (await Bun.stdin.text()).replace(/\n+$/, "");
if (level === "off" || !message) process.exit(0);

// The sender posts each line separately, so a message has to stay on one line.
const line = `[${level}] ${message.replaceAll("\n", " / ")}\n`;
mkdirSync(spool, { recursive: true });
appendFileSync(join(spool, `${resolve(channel)}.log`), line);
