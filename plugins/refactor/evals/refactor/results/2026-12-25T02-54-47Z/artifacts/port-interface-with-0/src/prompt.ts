import { type Message, type MessageStore, SessionNotFound } from "../vendor/agentkit/store";
import { HistoryStore } from "./history";

/**
 * The last `turns` turns, or none for a session that doesn't exist yet. A turn starts at a user message and runs
 * until the next one, so it can hold any number of messages and `load`'s message `limit` can't select it.
 */
async function recentTurns(store: MessageStore, sessionId: string, turns: number): Promise<Message[]> {
  let all: Message[];
  try {
    all = await store.load(sessionId);
  } catch (error) {
    if (error instanceof SessionNotFound) return [];
    throw error;
  }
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
