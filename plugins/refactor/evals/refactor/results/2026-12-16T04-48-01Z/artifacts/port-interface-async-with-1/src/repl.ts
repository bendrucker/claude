// Line-oriented chat for piping transcripts through the assistant.
import { createInterface } from "node:readline";
import { ask } from "./chat";
import { FileMessageStore } from "./message-store";

const [id = "demo", dir = "data/history"] = process.argv.slice(2);
const store = new FileMessageStore(dir);
const reply = (prompt: string) => `echo<${prompt.split("\n").length}>`;
// Lines are handled one at a time so each prompt sees the previous answer in history.
for await (const line of createInterface({ input: process.stdin })) console.log(await ask(store, id, line, reply));
