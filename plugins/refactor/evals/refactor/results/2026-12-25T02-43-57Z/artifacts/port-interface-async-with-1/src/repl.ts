// Line-oriented chat for piping transcripts through the assistant.
import { createInterface } from "node:readline";
import { ask } from "./chat";
import { HistoryStore } from "./history";

const [id = "demo", dir = "data/history"] = process.argv.slice(2);
const store = new HistoryStore(dir);
const reply = (prompt: string) => `echo<${prompt.split("\n").length}>`;
// Piped lines arrive all at once; finish each one before starting the next so its prompt sees the earlier answers.
for await (const line of createInterface({ input: process.stdin })) console.log(await ask(store, id, line, reply));
