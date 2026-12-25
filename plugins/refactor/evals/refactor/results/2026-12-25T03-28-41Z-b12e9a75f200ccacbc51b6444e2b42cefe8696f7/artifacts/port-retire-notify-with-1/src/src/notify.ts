// Queue an alert for the sender, which posts each line of <spool>/<channel>.log.
// usage: bun src/notify.ts [--level <level>] <channel> [message]
// With no message, the message is read from standard input.
// The level "off" and an empty message queue nothing; an empty level means the default.
import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

// Options end at the channel, so a message can start with a dash.
const args = process.argv.slice(2);
const options = { level: { type: "string", short: "l" } } as const;
const { tokens } = parseArgs({ args, options, strict: false, tokens: true });
const start = tokens.find((token) => token.kind === "positional")?.index ?? args.length;
const { values } = parseArgs({ args: args.slice(0, start), options });
const [channel, text] = args.slice(start);
if (!channel) {
  console.error("usage: notify [--level <level>] <channel> [message]");
  process.exit(64);
}

// The channel an alias in etc/aliases stands for, or the name itself.
const resolve = (name: string) => {
  const aliases = readFileSync(join(import.meta.dir, "../etc/aliases"), "utf8");
  const match = aliases.split("\n").map((line) => line.split("\t")).find(([alias]) => alias === name);
  return match?.[1] || name;
};

const spool = process.env.ALERT_SPOOL || "/var/spool/alerts";
const level = values.level || "info";
const message = text ?? (await Bun.stdin.text()).replace(/\n+$/, "");
if (level === "off" || message === "") process.exit(0);

// The sender posts each line separately, so a message has to stay on one.
mkdirSync(spool, { recursive: true });
appendFileSync(join(spool, `${resolve(channel)}.log`), `[${level}] ${message.replaceAll("\n", " / ")}\n`);
