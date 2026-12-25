// Queue an alert for the sender, which posts each line of <spool>/<channel>.log.
// usage: bun src/notify.ts [--level <level>] <channel> [message]
// With no message, the message is read from standard input.
// Level "off" and empty messages queue nothing. etc/aliases maps channel names.
import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

const usage = (): never => {
  console.error("usage: notify [--level <level>] <channel> [message]");
  process.exit(64);
};

// Options end at the first operand, so a message may start with a dash.
const parse = (args: string[]) => {
  const options = { level: { type: "string", short: "l" } } as const;
  const { tokens } = parseArgs({ args, options, strict: false, tokens: true });
  const end = tokens.find((token) => token.kind !== "option")?.index ?? args.length;
  try {
    const { values } = parseArgs({ args: args.slice(0, end), options });
    return { level: values.level || "info", operands: args.slice(args[end] === "--" ? end + 1 : end) };
  } catch {
    return usage();
  }
};

const resolve = (name: string) => {
  const aliases = readFileSync(join(import.meta.dir, "../etc/aliases"), "utf8");
  const entry = aliases.split("\n").map((line) => line.split("\t")).find(([alias]) => alias === name);
  return entry?.[1] || name;
};

const { level, operands } = parse(process.argv.slice(2));
const [channel, text] = operands;
if (!channel) usage();

const message = text ?? (await Bun.stdin.text()).replace(/\n+$/, "");
if (level !== "off" && message) {
  const spool = process.env.ALERT_SPOOL || "/var/spool/alerts";
  mkdirSync(spool, { recursive: true });
  appendFileSync(join(spool, `${resolve(channel)}.log`), `[${level}] ${message.replaceAll("\n", " / ")}\n`);
}
