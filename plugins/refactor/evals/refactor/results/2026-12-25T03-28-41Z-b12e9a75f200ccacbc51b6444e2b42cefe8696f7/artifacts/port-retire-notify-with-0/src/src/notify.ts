// Queue an alert for the sender, which posts each line of <spool>/<channel>.log.
// usage: bun src/notify.ts [--level <level>] <channel> [message]
// With no message, the message is read from standard input.
// A channel may be an alias from etc/aliases. Level "off" or an empty message queues nothing.
import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

const args = process.argv.slice(2);
const options = { level: { type: "string", short: "l" } } as const;
// Options end at the channel, so a message may start with a dash.
const { tokens } = parseArgs({ args, options, strict: false, tokens: true });
const start = tokens.find((token) => token.kind === "positional")?.index ?? args.length;
const { values } = parseArgs({ args: args.slice(0, start), options });
const [channel, text] = args.slice(start);
if (!channel) {
  console.error("usage: notify [--level <level>] <channel> [message]");
  process.exit(64);
}

// An empty level or spool means the default, since callers pass fields that may be blank.
const level = values.level || "info";
const spool = process.env.ALERT_SPOOL || "/var/spool/alerts";
const message = text ?? (await Bun.stdin.text()).replace(/\n+$/, "");
if (level === "off" || !message) process.exit(0);

// The channel an alias stands for, or the name itself.
const resolve = (name: string) => {
  const aliases = readFileSync(join(import.meta.dir, "../etc/aliases"), "utf8");
  const entry = aliases.split("\n").map((line) => line.split("\t")).find(([alias]) => alias === name);
  return entry?.[1] || name;
};

mkdirSync(spool, { recursive: true });
// The sender posts each line separately, so a message has to stay on one.
appendFileSync(join(spool, `${resolve(channel)}.log`), `[${level}] ${message.replaceAll("\n", " / ")}\n`);
