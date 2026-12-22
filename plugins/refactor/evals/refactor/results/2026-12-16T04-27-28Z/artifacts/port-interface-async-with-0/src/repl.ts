// Line-oriented chat for piping transcripts through the assistant.
import { createInterface } from "node:readline";
import { ask } from "./chat";
import { HistoryStore } from "./history";

const [id = "demo", dir = "data/history"] = process.argv.slice(2);
const store = new HistoryStore(dir);
const reply = (prompt: string) => `echo<${prompt.split("\n").length}>`;
// ask() is async now; chain the lines so each one sees the previous line's history
// and answers print in input order, as they did when the store was synchronous.
let queue = Promise.resolve();
createInterface({ input: process.stdin }).on("line", (line) => {
  queue = queue.then(async () => console.log(await ask(store, id, line, reply)));
});
