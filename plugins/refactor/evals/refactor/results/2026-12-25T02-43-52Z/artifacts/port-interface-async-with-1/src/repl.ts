// Line-oriented chat for piping transcripts through the assistant.
import { createInterface } from "node:readline";
import { ask } from "./chat";
import { HistoryStore } from "./history";

const [id = "demo", dir = "data/history"] = process.argv.slice(2);
const store = new HistoryStore(dir);
const reply = (prompt: string) => `echo<${prompt.split("\n").length}>`;
// One line at a time: each ask must see what the previous one appended. A "line" listener would not wait.
for await (const line of createInterface({ input: process.stdin })) {
  console.log(await ask(store, id, line, reply));
}
