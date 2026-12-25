import { SessionNotFound, type Message, type MessageStore } from "../vendor/agentkit/store";
import { HistoryStore } from "./history";

/**
 * The last `turns` turns, or nothing for a new session. A turn starts at a user message and runs until the next one,
 * so it can hold any number of messages and `load`'s message `limit` can't select it.
 */
async function recentTurns(store: MessageStore, sessionId: string, turns: number): Promise<Message[]> {
  const all: Message[] = await store.load(sessionId).catch((err) => {
    if (err instanceof SessionNotFound) return [];
    throw err;
  });
  const starts = all.flatMap((m, i) => (m.role === "user" ? [i] : []));
  const from = starts.length > turns ? starts[starts.length - turns] : 0;
  return all.slice(from);
}

export async function buildPrompt(store: MessageStore, sessionId: string, question: string): Promise<string> {
  const context = (await recentTurns(store, sessionId, 3)).map((m) => `${m.role}: ${m.content}`);
  return [...context, `user: ${question}`].join("\n");
}

if (import.meta.main) {
  console.log(await buildPrompt(new HistoryStore(), process.argv[2] ?? "demo", process.argv[3] ?? "what next?"));
}
