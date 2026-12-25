// Line-oriented chat for piping transcripts through the assistant.
import { createInterface } from "node:readline";
import { ask } from "./chat";
import { HistoryStore } from "./history";

const [id = "demo", dir = "data/history"] = process.argv.slice(2);
const store = new HistoryStore(dir);
const reply = (prompt: string) => `echo<${prompt.split("\n").length}>`;
// One line at a time: each prompt has to include the exchange before it. A "line" event
// handler would not wait for the previous ask() to finish.
for await (const line of createInterface({ input: process.stdin })) console.log(await ask(store, id, line, reply));
