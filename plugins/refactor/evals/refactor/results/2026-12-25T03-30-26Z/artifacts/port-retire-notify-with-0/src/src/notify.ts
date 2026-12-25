// Queue an alert for the sender, which posts each line of <spool>/<channel>.log.
// usage: bun src/notify.ts [--level <level>] <channel> [message]
// With no message, the message is read from standard input.
// Level "off" and empty messages queue nothing; an empty level means info.
// Options end at the channel, so a message may start with a dash.
import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

const args = process.argv.slice(2);
const options = { level: { type: "string", short: "l" } } as const;
const { tokens } = parseArgs({ args, options, allowPositionals: true, strict: false, tokens: true });
const end = tokens.find((token) => token.kind !== "option");
if (end?.kind === "positional") args.splice(end.index, 0, "--");
const { values, positionals } = parseArgs({ args, options, allowPositionals: true });
const [channel, text] = positionals;
if (!channel) {
  console.error("usage: notify [--level <level>] <channel> [message]");
  process.exit(64);
}

// The channel an alias stands for, or the name itself.
const resolve = (name: string) => {
  const aliases = readFileSync(join(import.meta.dir, "../etc/aliases"), "utf8");
  const entry = aliases.split("\n").map((line) => line.split("\t")).find(([alias]) => alias === name);
  return entry?.[1] || name;
};

const spool = process.env.ALERT_SPOOL || "/var/spool/alerts";
const level = values.level || "info";
const message = text ?? (await Bun.stdin.text()).replace(/\n+$/, "");
if (level === "off" || !message) process.exit(0);

mkdirSync(spool, { recursive: true });
// The sender posts each line separately, so a message has to stay on one line.
appendFileSync(join(spool, `${resolve(channel)}.log`), `[${level}] ${message.replaceAll("\n", " / ")}\n`);
