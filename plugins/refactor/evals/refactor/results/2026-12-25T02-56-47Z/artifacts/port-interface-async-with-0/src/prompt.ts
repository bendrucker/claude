import { type Message, type MessageStore, SessionNotFound } from "../vendor/agentkit/store";
import { HistoryStore } from "./history";

/** The last `turns` turns. A turn starts at a user message and runs until the next one. */
function recentTurns(messages: Message[], turns: number): Message[] {
  const starts = messages.flatMap((m, i) => (m.role === "user" ? [i] : []));
  return starts.length > turns ? messages.slice(starts[starts.length - turns]) : messages;
}

/** A session that has no history yet is a new conversation, not an error. */
async function loadOrEmpty(store: MessageStore, sessionId: string): Promise<Message[]> {
  try {
    return await store.load(sessionId);
  } catch (e) {
    if (e instanceof SessionNotFound) return [];
    throw e;
  }
}

export async function buildPrompt(store: MessageStore, sessionId: string, question: string): Promise<string> {
  // `load`'s limit counts messages and turns vary in length, so load everything and cut by turn here.
  const context = recentTurns(await loadOrEmpty(store, sessionId), 3).map((m) => `${m.role}: ${m.content}`);
  return [...context, `user: ${question}`].join("\n");
}

if (import.meta.main) {
  console.log(await buildPrompt(new HistoryStore(), process.argv[2] ?? "demo", process.argv[3] ?? "what next?"));
}
